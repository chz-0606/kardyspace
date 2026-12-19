"""临时投递的私有存储、过期清理与一次性领取。"""
import secrets
from collections import OrderedDict, deque
from datetime import timedelta
from mimetypes import guess_type
from pathlib import PurePosixPath
from threading import Lock
from time import monotonic
from uuid import uuid4

from anyio import CancelScope
from fastapi import HTTPException
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool
from starlette.responses import FileResponse

from app.core.database import SessionLocal, now
from app.models import DropItem
from app.schemas import owner, public
from app.services.storage import storage

MAX_BYTES = 25 * 1024 * 1024
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
EXTENSIONS = set("""
    txt md log csv tsv json yaml yml xml pdf doc docx ppt pptx xls xlsx odt ods odp rtf epub
    jpg jpeg png gif webp bmp tif tiff heic avif zip rar 7z tar gz bz2 xz
""".split())
failures = OrderedDict()
pickup_lock = Lock()


def owner_view(row):
    result = owner.DropOut.model_validate(row)
    if row.kind == "file":
        result.download_url = f"/api/owner/drops/{row.id}/download"
    return result


def create(db, *, ttl_hours, generate_code, **values):
    expires = now() + timedelta(hours=ttl_hours) if ttl_hours is not None else None
    for _ in range(10):
        code = "".join(secrets.choice(ALPHABET) for _ in range(4)) if generate_code else None
        row = DropItem(**values, expires_at=expires, pickup_code=code)
        db.add(row)
        try:
            db.commit()
            return owner_view(row)
        except IntegrityError:
            db.rollback()
            if not code or not db.scalar(select(DropItem.id).where(DropItem.pickup_code == code)):
                raise
    raise HTTPException(409, "暂时无法分配提取码")


def upload(db, file, title, **options):
    name = PurePosixPath((file.filename or "").replace("\\", "/")).name
    if (not name or len(name) > 255 or any(not c.isprintable() for c in name)
            or PurePosixPath(name).suffix.lower()[1:] not in EXTENSIONS):
        raise HTTPException(400, "文件名或类型不支持")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "文件不能超过 25 MiB")
    key = "drops/" + uuid4().hex
    try:
        storage.put(key, data)
        return create(db, kind="file", title=title or name, file_name=name, size_bytes=len(data),
                      mime_type=guess_type(name)[0] or "application/octet-stream", object_key=key, **options)
    except Exception:
        storage.delete(key)
        raise


def remove(db, row):
    db.delete(row)
    db.commit()
    if row.object_key:
        storage.delete(row.object_key)


def active_items(db):
    expired = db.scalars(select(DropItem).where(DropItem.expires_at <= now())).all()
    if expired:
        for row in expired:
            db.delete(row)
        db.commit()
        for row in expired:
            if row.object_key:
                storage.delete(row.object_key)
    return db.scalars(select(DropItem).order_by(DropItem.created_at.desc(), DropItem.id.desc()))


def burn_file(row_id, key):
    with SessionLocal() as db:
        db.execute(delete(DropItem).where(DropItem.id == row_id, DropItem.object_key == key))
        db.commit()
    storage.delete(key)


class OneTimeFile(FileResponse):
    """只能领取一次，忽略分段请求；连接中断时也要清理。"""

    def __init__(self, row, **kwargs):
        super().__init__(**kwargs)
        self.row_id = row.id
        self.key = row.object_key
        self.headers["accept-ranges"] = "none"

    async def __call__(self, scope, receive, send):
        headers = [(k, v) for k, v in scope["headers"] if k.lower() != b"range"]
        try:
            await super().__call__({**scope, "headers": headers}, receive, send)
        finally:
            with CancelScope(shield=True):
                await run_in_threadpool(burn_file, self.row_id, self.key)


def download(db, row, public_read=False):
    if row.expires_at and row.expires_at <= now():
        remove(db, row)
        raise HTTPException(404, "文件已过期")
    if row.kind != "file" or not row.object_key or not storage.path(row.object_key).is_file():
        raise HTTPException(404, "文件不存在")
    stmt = update(DropItem).where(DropItem.id == row.id, DropItem.object_key == row.object_key)
    burn = public_read and row.burn_after_read
    if public_read:
        stmt = stmt.where(DropItem.pickup_code == row.pickup_code)
        if burn:
            # 先原子地收回提取码，文件必须保留到响应发送完毕。
            stmt = stmt.values(pickup_code=None)
    if not db.execute(stmt.values(download_count=DropItem.download_count + 1)).rowcount:
        raise HTTPException(404, "文件不存在")
    db.commit()
    options = dict(path=storage.path(row.object_key), filename=row.file_name, media_type=row.mime_type,
                   headers={"X-Content-Type-Options": "nosniff"})
    return OneTimeFile(row, **options) if burn else FileResponse(**options)


def read_code(db, code, file):
    if len(code) != 4 or any(char not in ALPHABET for char in code):
        raise HTTPException(404, "提取码无效或已过期")
    row = db.scalar(select(DropItem).where(DropItem.pickup_code == code))
    if row and row.expires_at and row.expires_at <= now():
        remove(db, row)
        row = None
    if not row:
        raise HTTPException(404, "提取码无效或已过期")
    if file:
        return download(db, row, public_read=True)
    result = public.Pickup.model_validate(row)
    if row.kind == "file":
        result.download_url = f"/api/public/drops/pickup/{code}/file"
    elif row.burn_after_read:
        if not db.execute(delete(DropItem).where(DropItem.id == row.id, DropItem.pickup_code == code)).rowcount:
            raise HTTPException(404, "提取码无效或已过期")
        db.commit()
    return result


def pickup(db, request, code, file=False):
    ip = request.client.host if request.client else "-"
    # 两个入口共用失败窗口。文件传输发生在退出锁之后。
    with pickup_lock:
        t = monotonic()
        attempts = failures.pop(ip, deque())
        while attempts and attempts[0] <= t - 300:
            attempts.popleft()
        failures[ip] = attempts
        if len(failures) > 4096:
            failures.popitem(last=False)
        if len(attempts) < 10:
            try:
                return read_code(db, code.upper(), file)
            except HTTPException as exc:
                if exc.status_code != 404:
                    raise
                attempts.append(t)
                if len(attempts) < 10:
                    raise
        raise HTTPException(429, "提取失败次数过多，请稍后重试")
