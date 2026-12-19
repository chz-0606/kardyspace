import colorsys
import math
import struct
from datetime import datetime
from io import BytesIO
from threading import Lock
from uuid import uuid4

from fastapi import HTTPException
from PIL import Image, ImageCms, ImageOps

from app.core.config import settings
from app.core.database import utc
from app.models import MediaAsset
from app.services.storage import storage

MAX_BYTES = 25 * 1024 * 1024
pipeline_lock = Lock()
FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}


def read_exif(image):
    exif = image.getexif()
    data = dict(exif)
    if 34665 in exif:
        data.update(exif.get_ifd(34665))
    result = {}
    for tag, name in ((272, "camera"), (42036, "lens")):
        if isinstance(data.get(tag), str):
            result[name] = data[tag].strip(" \x00")[:128]
    for tag, name, fmt in (
        (37386, "focal_length", lambda x: f"{x:g}mm"),
        (33437, "aperture", lambda x: f"f/{x:g}"),
        (33434, "shutter", lambda x: f"1/{round(1/x)}s" if x < 1 else f"{x:g}s"),
        (34855, "iso", lambda x: f"{x:g}"),
    ):
        try:
            number = float(data.get(tag))
            if math.isfinite(number) and number > 0:
                result[name] = fmt(number)
        except (TypeError, ValueError, ArithmeticError):
            continue
    try:
        date_text = str(data.get(36867) or data.get(306)).strip(" \x00")
        offset = str(data.get(36881, "")).strip(" \x00")
        shot = datetime.strptime(date_text + offset, "%Y:%m:%d %H:%M:%S" + ("%z" if offset else ""))
        result["shot_at"] = utc(shot).isoformat()
    except (ValueError, OverflowError):
        pass
    return result


def srgb(image):
    profile = image.info.get("icc_profile")
    alpha = "A" in image.getbands() or "transparency" in image.info
    if alpha:
        image = image.convert("RGBA")
    if profile:
        source = ImageCms.ImageCmsProfile(BytesIO(profile))
        if image.mode not in ("L", "CMYK", "RGB", "RGBA"):
            image = image.convert("RGB")
        return ImageCms.profileToProfile(image, source, ImageCms.createProfile("sRGB"),
                                         outputMode="RGBA" if alpha else "RGB")
    return image if image.mode in ("RGB", "RGBA") else image.convert("RGB")


def color_tag(image):
    pixel = image.convert("RGB").resize((1, 1), Image.Resampling.BOX).getpixel((0, 0))
    hue, saturation, value = colorsys.rgb_to_hsv(*(v / 255 for v in pixel))
    degrees = hue * 360
    if saturation < 0.08 or value < 0.06:
        return "mono"
    if saturation < 0.18:
        return "neutral"
    if 65 <= degrees < 165:
        return "green"
    if 165 <= degrees < 265:
        return "blue"
    return "warm" if degrees < 65 or degrees > 315 else "neutral"


def render(raw):
    with Image.open(BytesIO(raw), formats=list(FORMATS)) as source:
        if source.width * source.height > settings.max_pixels:
            raise HTTPException(413, "图片像素数超过上限")
        if getattr(source, "is_animated", False):
            raise HTTPException(400, "仅支持静态图片")
        ext, mime = FORMATS[source.format], Image.MIME[source.format]
        exif = read_exif(source)
        ImageOps.exif_transpose(source, in_place=True)
        width, height = source.size
        # 先缩小再转换色彩，避免数个全分辨率缓冲区同时驻留。
        source.thumbnail((1920, 1920), Image.Resampling.LANCZOS)
        image = srgb(source)
        outputs = {}
        for kind, edge in (("display", 1920), ("thumb", 480)):
            image.thumbnail((edge, edge), Image.Resampling.LANCZOS)
            # 从像素新建画布，编码器无法继承 EXIF、ICC、XMP 或注释。
            clean = Image.frombytes(image.mode, image.size, image.tobytes())
            buf = BytesIO()
            clean.save(buf, format="WEBP", quality=86, method=4)
            outputs[kind] = buf.getvalue()
        return ext, mime, width, height, exif, color_tag(image), outputs


def save_media(db, stream, usage_type, visibility):
    """锁覆盖读取、解码、派生与落盘。由调用方提交数据库事务。"""
    with pipeline_lock:
        raw = stream.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise HTTPException(413, "图片不能超过 25 MB")
        try:
            ext, mime, width, height, exif, color, variants = render(raw)
        except Image.DecompressionBombError as exc:
            raise HTTPException(413, "图片像素数超过上限") from exc
        except (OSError, ValueError, TypeError, SyntaxError, KeyError, IndexError,
                struct.error, ImageCms.PyCMSError, ArithmeticError) as exc:
            raise HTTPException(400, "图片损坏、色彩配置无效或格式不支持") from exc

        uid = uuid4().hex
        asset = MediaAsset(
            object_key=f"original/{uid}.{ext}", thumb_key=f"thumb/{uid}.webp",
            display_key=f"display/{uid}.webp", storage_provider=storage.provider,
            usage_type=usage_type, visibility=visibility, mime_type=mime,
            size_bytes=len(raw), width=width, height=height, exif_public=exif, dominant_color=color,
        )
        written = []
        try:
            for key, payload in ((asset.object_key, raw), (asset.display_key, variants["display"]),
                                 (asset.thumb_key, variants["thumb"])):
                storage.put(key, payload)
                written.append(key)
            db.add(asset)
            db.flush()
        except Exception:
            for key in written:
                storage.delete(key)
            raise
        return asset
