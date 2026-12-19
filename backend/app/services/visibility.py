"""所有访客查询和序列化都从这里取规则。"""
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import joinedload, selectinload

from app.core.database import LOCAL, now, utc
from app.models import Entry, MediaAsset, Photo, PhotoRoll, ShelfItem, media_refs
from app.schemas import public as out
from app.services.storage import storage


def public_entries():
    return and_(Entry.visibility == "public", Entry.publish_status == "published",
                Entry.entry_type != "vault")


def unlocked(at):
    return or_(Entry.entry_type != "letter", Entry.unlock_at.is_(None), Entry.unlock_at <= at)


def locked(entry, at):
    return entry.entry_type == "letter" and entry.unlock_at is not None and utc(entry.unlock_at) > at


def entries():
    return select(Entry).where(public_entries()).options(
        joinedload(Entry.cover), selectinload(Entry.tags))


def visible_photo():
    return and_(Photo.visibility == "public",
                or_(Photo.roll_id.is_(None), Photo.roll.has(PhotoRoll.visibility == "public")))


def photos():
    return select(Photo).where(
        visible_photo(), Photo.media.has(MediaAsset.visibility == "public")
    ).options(joinedload(Photo.media), joinedload(Photo.roll))


def entry_reference(media_id):
    return or_(Entry.cover_media_id == media_id, Entry.id.in_(
        select(media_refs.c.entry_id).where(media_refs.c.media_id == media_id)))


def publish_media(db, asset):
    if asset.usage_type != "vault" and not db.scalar(select(
            select(Entry.id).where(entry_reference(asset.id), Entry.visibility == "private").exists())):
        asset.visibility = "public"


def may_serve(db, asset):
    # 每次访问都要求存在有效的公开引用，撤回最后一条引用即失效。
    if asset.visibility != "public":
        return False
    return db.scalar(select(or_(
        select(Photo.id).where(Photo.media_id == asset.id, visible_photo()).exists(),
        select(Entry.id).where(entry_reference(asset.id), public_entries(), unlocked(now())).exists(),
        select(ShelfItem.id).where(ShelfItem.cover_media_id == asset.id, ShelfItem.visibility == "public").exists(),
    )))


def shelf_view(row):
    result = out.ShelfItem.model_validate(row)
    if row.cover and row.cover.visibility == "public":
        result.cover_url = storage.url(row.cover.thumb_key)
    return result


def local_day(value):
    return utc(value).astimezone(LOCAL).date()


def entry_route(entry):
    return f"/{entry.station_id}/{entry.slug}"


def photo_route(photo):
    return f"/darkroom?photo={photo.id}"


def entry_summary(entry, at):
    sealed = locked(entry, at)
    cover = entry.cover
    meta = {k: v for k, v in entry.extra_meta.items()
            if k in ("tech_stack", "status", "language", "badge", "postcard_note", "postcard_location")
            and (isinstance(v, str) or isinstance(v, list) and all(isinstance(i, str) for i in v))}
    repo = entry.extra_meta.get("repo")
    if isinstance(repo, str) and repo.startswith(("http://", "https://")):
        meta["repo"] = repo
    return out.EntrySummary(
        id=entry.id, slug=entry.slug, station_id=entry.station_id, entry_type=entry.entry_type,
        title=entry.title, summary="" if sealed else entry.summary, is_locked=sealed,
        cover_url=storage.url(cover.thumb_key) if not sealed and cover and cover.visibility == "public" else None,
        maturity=None if sealed else entry.maturity, unlock_at=entry.unlock_at, occurred_at=entry.occurred_at,
        first_published_at=entry.first_published_at, updated_at=entry.updated_at,
        tags=[] if sealed else [tag.name for tag in entry.tags], extra_meta={} if sealed else meta,
    )


def photo_view(photo):
    media = photo.media
    return out.Photo(
        id=photo.id, roll_slug=photo.roll.slug if photo.roll else None,
        roll_title=photo.roll.title if photo.roll else None, series_tag=photo.series_tag,
        thumb_url=storage.url(media.thumb_key), display_url=storage.url(media.display_key),
        width=media.width, height=media.height, exif_public=media.exif_public,
        dominant_color=media.dominant_color, back_note=photo.back_note, shot_at=photo.shot_at,
        featured_in_film=photo.featured_in_film,
    )


def roll_views(db, rolls):
    ids = [roll.id for roll in rolls]
    if not ids:
        return []
    # 仅从该胶卷可见的照片中解析封面和计数，指定封面失效时回退到第一张。
    covers = {}
    counts = {}
    selected = {r.id: r.cover_photo_id for r in rolls}
    rows = (select(Photo.roll_id, Photo.id, MediaAsset.thumb_key)
            .join(MediaAsset, Photo.media_id == MediaAsset.id)
            .where(Photo.roll_id.in_(ids), visible_photo(), MediaAsset.visibility == "public")
            .order_by(Photo.sort_order, Photo.id))
    for rid, pid, key in db.execute(rows):
        counts[rid] = counts.get(rid, 0) + 1
        if rid not in covers or selected[rid] == pid:
            covers[rid] = storage.url(key)
    return [out.Roll(id=r.id, slug=r.slug, title=r.title, description=r.description,
                     shot_date=r.shot_date or local_day(r.first_published_at or now()), location=r.location,
                     cover_thumb_url=covers.get(r.id), photo_count=counts.get(r.id, 0)) for r in rolls]
