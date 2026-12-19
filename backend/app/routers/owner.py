from datetime import datetime
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.routing import APIRoute
from sqlalchemy import select, update
from sqlalchemy.orm import Session, selectinload
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.formparsers import MultiPartException

from app.core.database import SessionLocal, get_db, now, utc
from app.core.security import require_owner
from app.models import (CalendarItem, DropItem, Entry, MediaAsset, Photo, PhotoRoll, Resource,
                        ShelfItem, Tag, User, entry_tags, media_refs, photo_tags)
from app.schemas import owner as schema
from app.schemas.public import Profile
from app.services import drops
from app.services.media_pipeline import MAX_BYTES, save_media
from app.services.search import search
from app.services.storage import storage
from app.services.visibility import locked, publish_media


def authorize(request):
    with SessionLocal() as db:
        require_owner(request, db)


async def limited_form(request, max_fields, max_bytes):
    # 对分块传输也限制总量。用解析器自己的异常让它关闭已创建的临时文件。
    limit = max_bytes + 65536
    length = request.headers.get("content-length", "")
    if length.isdecimal() and int(length) > limit:
        raise HTTPException(413, "上传请求过大")
    received = 0

    async def receive():
        nonlocal received
        message = await request.receive()
        received += len(message.get("body", b""))
        if received > limit:
            raise MultiPartException("上传请求过大")
        return message

    bounded = Request(request.scope, receive=receive)
    try:
        await bounded.form(max_files=1, max_fields=max_fields, max_part_size=4096)
    except StarletteHTTPException as exc:
        if received > limit:
            raise HTTPException(413, "上传请求过大") from exc
        raise
    return bounded


class OwnerRoute(APIRoute):
    """在 FastAPI 解析 JSON/multipart 之前统一鉴权，避免匿名上传消耗磁盘。"""
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def guarded(request: Request):
            await run_in_threadpool(authorize, request)
            if request.headers.get("content-type", "").lower().startswith("multipart/form-data"):
                if self.endpoint not in (upload, upload_drop):
                    raise HTTPException(400, "仅上传接口接受文件")
                if self.endpoint is upload_drop:
                    request = await limited_form(request, 4, drops.MAX_BYTES)
                else:
                    request = await limited_form(request, 2, MAX_BYTES)
            return await handler(request)
        return guarded


router = APIRouter(prefix="/api/owner", route_class=OwnerRoute, tags=["站主"])
DB = Annotated[Session, Depends(get_db)]


def get(db, model, key):
    row = db.get(model, key)
    if row is None:
        raise HTTPException(404, "记录不存在")
    return row


def columns(row):
    return {column.key: getattr(row, column.key) for column in row.__table__.columns}


def media_urls(media):
    base = f"/api/owner/media/{media.id}"
    return {"thumb_url": base + "/thumb", "display_url": base + "/display"}


def view(row):
    if isinstance(row, Entry):
        return schema.EntryOut(**columns(row), tags=[t.name for t in row.tags], is_locked=locked(row, now()),
                               media_ids=[m.id for m in row.media],
                               cover_url=media_urls(row.cover)["thumb_url"] if row.cover else None)
    if isinstance(row, Photo):
        media = row.media
        visible = (row.visibility == media.visibility == "public" and
                   (row.roll_id is None or row.roll.visibility == "public"))
        return schema.PhotoOut(**columns(row), tags=[t.name for t in row.tags], **media_urls(media),
                               width=media.width, height=media.height, exif_public=media.exif_public,
                               dominant_color=media.dominant_color, effective_public=visible)
    return row


def tag_objects(db, names):
    names = list(dict.fromkeys(s.strip() for s in names if s.strip()))
    existing = {t.name: t for t in db.scalars(select(Tag).where(Tag.name.in_(names)))}
    return [existing[name] if name in existing else Tag(name=name) for name in names]


def save(db, row, data):
    values = data.model_dump(exclude_unset=True)
    values.pop("expected_version", None)
    if isinstance(row, (Entry, PhotoRoll)) and not row.slug and not values.get("slug"):
        values["slug"] = uuid4().hex
    if "tags" in values:
        row.tags = tag_objects(db, values.pop("tags"))
    if "media_ids" in values:
        row.media = [get(db, MediaAsset, mid) for mid in dict.fromkeys(values.pop("media_ids"))]
    if isinstance(row, Photo):
        media = get(db, MediaAsset, values.get("media_id", row.media_id))
        if not row.id and not values.get("shot_at") and media.exif_public.get("shot_at"):
            values["shot_at"] = datetime.fromisoformat(media.exif_public["shot_at"])
    for key, value in values.items():
        if key in ("occurred_at", "shot_at") and value is None:
            continue
        setattr(row, key, utc(value) if isinstance(value, datetime) else value)

    if row.visibility == "public":
        if isinstance(row, Photo) and ("visibility" in values or "media_id" in values):
            publish_media(db, media)
        if isinstance(row, ShelfItem) and row.cover_media_id and ("visibility" in values or "cover_media_id" in values):
            publish_media(db, get(db, MediaAsset, row.cover_media_id))
    if isinstance(row, Entry):
        if row.entry_type == "vault" and row.visibility == "public":
            raise HTTPException(400, "储物间条目必须为私密")
        if row.visibility == "public" and row.publish_status == "published" and not row.first_published_at:
            row.first_published_at = now()
    elif isinstance(row, (Photo, PhotoRoll, CalendarItem, Resource)):
        if row.visibility == "public" and not row.first_published_at:
            row.first_published_at = now()
    if isinstance(row, CalendarItem):
        if row.is_done and not row.completed_at:
            row.completed_at = now()
        elif not row.is_done:
            row.completed_at = None
    db.add(row)
    db.commit()
    db.refresh(row)
    return view(row)


def remove(db, model, key):
    db.delete(get(db, model, key))
    db.commit()
    return {"ok": True}


@router.put("/profile", response_model=Profile)
def put_profile(data: schema.ProfileWrite, db: DB):
    owner = get(db, User, 1)
    profile = Profile.model_validate({**owner.profile_json, **data.model_dump(mode="json", exclude_unset=True)})
    owner.profile_json = profile.model_dump(mode="json")
    db.commit()
    return profile


@router.get("/entries", response_model=list[schema.EntryOut])
def entries(db: DB, station: str = "", publish_status: str = "", visibility: str = "", entry_type: str = ""):
    stmt = select(Entry).options(selectinload(Entry.media), selectinload(Entry.tags), selectinload(Entry.cover))
    for column, value in ((Entry.station_id, station), (Entry.publish_status, publish_status),
                          (Entry.visibility, visibility), (Entry.entry_type, entry_type)):
        if value:
            stmt = stmt.where(column == value)
    return [view(row) for row in db.scalars(stmt.order_by(Entry.updated_at.desc()))]


@router.post("/entries", response_model=schema.EntryOut)
def create_entry(data: schema.EntryCreate, db: DB):
    return save(db, Entry(station_id=data.station_id, entry_type=data.entry_type), data)


@router.patch("/entries/{id}", response_model=schema.EntryOut)
def edit_entry(id: int, data: schema.EntryPatch, db: DB):
    # CAS 与后续正文/标签写入同一事务。即使只改关联表也要递增版本。
    result = db.execute(update(Entry).where(Entry.id == id, Entry.version == data.expected_version)
                        .values(version=Entry.version + 1, updated_at=now()))
    if not result.rowcount:
        get(db, Entry, id)
        raise HTTPException(409, "版本冲突，请刷新后重试")
    return save(db, get(db, Entry, id), data)


@router.delete("/entries/{id}")
def delete_entry(id: int, db: DB):
    return remove(db, Entry, id)


@router.post("/media/upload", response_model=schema.MediaAssetOut, response_model_exclude_unset=True)
def upload(db: DB, file: UploadFile = File(...), usage_type: Literal["photo", "attachment", "avatar", "vault"] = Form("photo"),
           visibility: schema.Visibility = Form("private")):
    if usage_type == "vault" and visibility == "public":
        raise HTTPException(400, "储物间媒体必须为私密")
    asset = save_media(db, file.file, usage_type, visibility)
    db.commit()
    return {**{k: getattr(asset, k) for k in schema.MediaAssetOut.model_fields
               if k not in ("thumb_url", "display_url", "public_display_url")},
            **media_urls(asset),
            "public_display_url": storage.url(asset.display_key) if asset.visibility == "public" else None}


@router.get("/media/{id}/thumb")
def thumb(id: int, db: DB):
    return storage.serve(get(db, MediaAsset, id).thumb_key, "image/webp")


@router.get("/media/{id}/display")
def display(id: int, db: DB):
    return storage.serve(get(db, MediaAsset, id).display_key, "image/webp")


@router.get("/media/{id}/original")
def original(id: int, db: DB):
    media = get(db, MediaAsset, id)
    return storage.serve(media.object_key, media.mime_type, download=True)


@router.get("/photo-rolls", response_model=list[schema.RollOut])
def rolls(db: DB):
    return db.scalars(select(PhotoRoll).order_by(PhotoRoll.id.desc())).all()


@router.post("/photo-rolls", response_model=schema.RollOut)
def create_roll(data: schema.RollCreate, db: DB):
    return save(db, PhotoRoll(), data)


@router.patch("/photo-rolls/{id}", response_model=schema.RollOut)
def edit_roll(id: int, data: schema.RollPatch, db: DB):
    return save(db, get(db, PhotoRoll, id), data)


@router.delete("/photo-rolls/{id}")
def delete_roll(id: int, db: DB):
    return remove(db, PhotoRoll, id)


@router.get("/photos", response_model=list[schema.PhotoOut])
def photos(db: DB):
    stmt = select(Photo).options(selectinload(Photo.tags), selectinload(Photo.media), selectinload(Photo.roll))
    return [view(p) for p in db.scalars(stmt.order_by(Photo.sort_order, Photo.id.desc()))]


@router.post("/photos", response_model=schema.PhotoOut)
def create_photo(data: schema.PhotoCreate, db: DB):
    return save(db, Photo(), data)


@router.patch("/photos/{id}", response_model=schema.PhotoOut)
def edit_photo(id: int, data: schema.PhotoPatch, db: DB):
    return save(db, get(db, Photo, id), data)


@router.delete("/photos/{id}")
def delete_photo(id: int, db: DB):
    return remove(db, Photo, id)


@router.get("/calendar", response_model=list[schema.CalendarOut])
def calendar(db: DB):
    return db.scalars(select(CalendarItem).order_by(CalendarItem.plan_date, CalendarItem.id)).all()


@router.post("/calendar", response_model=schema.CalendarOut)
def create_item(data: schema.CalendarCreate, db: DB):
    return save(db, CalendarItem(), data)


@router.patch("/calendar/{id}", response_model=schema.CalendarOut)
def edit_item(id: int, data: schema.CalendarPatch, db: DB):
    return save(db, get(db, CalendarItem, id), data)


@router.delete("/calendar/{id}")
def delete_item(id: int, db: DB):
    return remove(db, CalendarItem, id)


@router.post("/calendar/{id}/promote-draft", response_model=schema.EntryOut)
def promote(id: int, db: DB, data: schema.Promote | None = None):
    # 首句 UPDATE 获取写锁（SQLite 也有效），后到的请求会在提交后读取同一个输出。
    db.execute(update(CalendarItem).where(CalendarItem.id == id).values(is_done=True))
    item = get(db, CalendarItem, id)
    item.completed_at = item.completed_at or now()
    if item.output_entry_id is None:
        draft = Entry(slug=f"plan-{id}-{uuid4().hex}", station_id="library", entry_type=data.entry_type if data else "til",
                      title=item.title, content_md=item.note, publish_status="draft", visibility="private")
        db.add(draft)
        db.flush()
        item.output_entry_id = draft.id
    else:
        draft = get(db, Entry, item.output_entry_id)
    db.commit()
    return view(draft)


@router.get("/resources", response_model=list[schema.ResourceOut])
def resources(db: DB):
    return db.scalars(select(Resource).order_by(Resource.id.desc())).all()


@router.post("/resources", response_model=schema.ResourceOut)
def create_resource(data: schema.ResourceCreate, db: DB):
    return save(db, Resource(), data)


@router.patch("/resources/{id}", response_model=schema.ResourceOut)
def edit_resource(id: int, data: schema.ResourcePatch, db: DB):
    return save(db, get(db, Resource, id), data)


@router.delete("/resources/{id}")
def delete_resource(id: int, db: DB):
    return remove(db, Resource, id)


@router.get("/shelf", response_model=list[schema.ShelfOut])
def shelf(db: DB):
    return db.scalars(select(ShelfItem).order_by(ShelfItem.occurred_at.desc(), ShelfItem.id.desc())).all()


@router.post("/shelf", response_model=schema.ShelfOut)
def create_shelf(data: schema.ShelfCreate, db: DB):
    return save(db, ShelfItem(), data)


@router.patch("/shelf/{id}", response_model=schema.ShelfOut)
def edit_shelf(id: int, data: schema.ShelfPatch, db: DB):
    return save(db, get(db, ShelfItem, id), data)


@router.delete("/shelf/{id}")
def delete_shelf(id: int, db: DB):
    return remove(db, ShelfItem, id)


@router.get("/drops", response_model=list[schema.DropOut])
def list_drops(db: DB):
    return [drops.owner_view(row) for row in drops.active_items(db)]


@router.post("/drops/text", response_model=schema.DropOut)
def drop_text(data: schema.DropText, db: DB):
    return drops.create(db, kind="text", size_bytes=len(data.content_text.encode()), mime_type="text/plain",
                        **data.model_dump())


@router.post("/drops/file", response_model=schema.DropOut)
def upload_drop(db: DB, file: UploadFile = File(...), title: str = Form("", max_length=300),
                ttl_hours: schema.TTL | None = Form(None), generate_code: bool = Form(False),
                burn_after_read: bool = Form(False)):
    return drops.upload(db, file, title, ttl_hours=ttl_hours, generate_code=generate_code,
                        burn_after_read=burn_after_read)


@router.get("/drops/{id}/download")
def download_drop(id: int, db: DB):
    return drops.download(db, get(db, DropItem, id))


@router.delete("/drops/{id}")
def delete_drop(id: int, db: DB):
    drops.remove(db, get(db, DropItem, id))
    return {"ok": True}


@router.get("/export")
def export(db: DB):
    owner = get(db, User, 1)
    result = {"username": owner.username, "profile": Profile.model_validate(owner.profile_json)}
    for model in (Entry, Tag, PhotoRoll, Photo, MediaAsset, Resource, CalendarItem, ShelfItem, DropItem):
        rows = drops.active_items(db) if model is DropItem else db.scalars(select(model).order_by(model.id))
        result[model.__tablename__] = [columns(row) for row in rows]
    for table in (entry_tags, photo_tags, media_refs):
        result[table.name] = [dict(row) for row in db.execute(select(table)).mappings()]
    return result


@router.get("/search")
def owner_search(db: DB, q: Annotated[str, Query(min_length=1, max_length=200)]):
    return search(db, q, owner=True)
