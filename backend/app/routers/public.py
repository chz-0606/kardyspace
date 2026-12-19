from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from typing import Annotated, get_args

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, defer, joinedload

from app.core.config import settings
from app.core.database import LOCAL, get_db, now
from app.models import Entry, MediaAsset, Photo, PhotoRoll, Resource, ShelfItem, Tag, User
from app.schemas import public as out
from app.services import drops, visibility as vis
from app.services.search import search
from app.services.storage import storage
from app.services.timeline import calendar_items, calendar_events, on_this_day

router = APIRouter(prefix="/api/public", tags=["公开"])
media_router = APIRouter()
DB = Annotated[Session, Depends(get_db)]
PageNumber = Annotated[int, Query(ge=1, le=1000000)]
PageSize = Annotated[int, Query(ge=1, le=100)]
Year = Annotated[int | None, Query(ge=2, le=9998)]


@router.get("/health", response_model=out.Health)
def health(db: DB):
    try:
        db.execute(select(1))
        settings.media_dir.mkdir(parents=True, exist_ok=True)
    except Exception as exc:
        raise HTTPException(503, "依赖服务暂不可用") from exc
    return {"status": "ok", "server_time": now()}


@router.get("/profile", response_model=out.Profile)
def profile(db: DB):
    return out.Profile.model_validate(db.scalar(select(User.profile_json)) or {})


@router.get("/home", response_model=out.Home)
def home(db: DB):
    at = now()
    stations = []
    active_since = at - timedelta(days=7)
    for station in get_args(out.Station):
        featured = None
        if station == "darkroom":
            active = PhotoRoll.visibility == "public"
            count, latest = db.execute(select(func.count(PhotoRoll.id), func.max(PhotoRoll.first_published_at))
                                       .where(active)).one()
            roll = db.scalar(select(PhotoRoll).where(active)
                             .order_by(PhotoRoll.first_published_at.desc().nulls_last(), PhotoRoll.id.desc()).limit(1))
            if roll:
                view = vis.roll_views(db, [roll])[0]
                featured = out.Featured(kind="photo_roll", slug=roll.slug, title=roll.title,
                                        summary=roll.description, occurred_at=view.shot_date, badge="胶卷",
                                        cover_url=view.cover_thumb_url)
            photo_latest = db.scalar(select(func.max(Photo.first_published_at)).where(
                vis.visible_photo(), Photo.media.has(MediaAsset.visibility == "public")))
            if photo_latest and (not latest or photo_latest > latest):
                latest = photo_latest
        elif station == "tools":
            count, latest = db.execute(select(func.count(Resource.id), func.max(Resource.first_published_at))
                                       .where(Resource.visibility == "public")).one()
        elif station == "clock":
            items = list(calendar_items(db))
            count = len(items)
            latest = max((item.first_published_at for item in items if item.first_published_at), default=None)
        else:
            active = (vis.public_entries(), Entry.station_id == station)
            count, latest = db.execute(select(func.count(Entry.id), func.max(Entry.first_published_at))
                                       .where(*active)).one()
            entry = db.scalar(vis.entries().where(Entry.station_id == station, vis.unlocked(at))
                              .order_by(Entry.is_pinned.desc(), Entry.first_published_at.desc().nulls_last(),
                                        Entry.id.desc()).limit(1))
            if entry:
                featured = out.Featured(kind="entry", slug=entry.slug, title=entry.title,
                                        summary=entry.summary, occurred_at=vis.local_day(entry.occurred_at),
                                        badge=entry.entry_type, cover_url=vis.entry_summary(entry, at).cover_url)
        stations.append(out.StationInfo(station_id=station, public_count=count, latest_published_at=latest,
                                        recently_active=latest is not None and latest >= active_since,
                                        featured=featured))
    return out.Home(now=profile(db).now, stations=stations)


def paginate(db, stmt, page, page_size, project):
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    rows = db.scalars(stmt.limit(page_size).offset((page - 1) * page_size))
    return {"items": [project(row) for row in rows], "page": page, "page_size": page_size, "total": total}


@router.get("/entries", response_model=out.Page[out.EntrySummary])
def entries(db: DB, station: str = "", entry_type: str = "", tag: str = "", maturity: str = "",
            page: PageNumber = 1, page_size: PageSize = 20):
    at = now()
    stmt = vis.entries().options(defer(Entry.content_md), defer(Entry.draft_content_md))
    if station:
        stmt = stmt.where(Entry.station_id == station)
    if entry_type:
        stmt = stmt.where(Entry.entry_type == entry_type)
    if tag:
        stmt = stmt.where(vis.unlocked(at), Entry.tags.any(Tag.name == tag))
    if maturity:
        stmt = stmt.where(vis.unlocked(at), Entry.maturity == maturity)
    stmt = stmt.order_by(Entry.is_pinned.desc(), Entry.first_published_at.desc().nulls_last(), Entry.id.desc())
    return paginate(db, stmt, page, page_size, lambda row: vis.entry_summary(row, at))


@router.get("/entries/{slug}", response_model=out.EntryDetail)
def entry_detail(slug: str, db: DB):
    at = now()
    entry = db.scalar(vis.entries().where(Entry.slug == slug))
    if not entry:
        raise HTTPException(404, "条目不存在")
    data = vis.entry_summary(entry, at).model_dump()
    related = []
    if not data["is_locked"]:
        data["content_md"] = entry.content_md
        stmt = (vis.entries().where(Entry.id != entry.id, Entry.station_id == entry.station_id,
                                    vis.unlocked(at)).order_by(Entry.first_published_at.desc()).limit(4))
        related = [vis.entry_summary(row, at) for row in db.scalars(stmt)]
    return out.EntryDetail(**data, related=related)


@router.get("/photo-rolls", response_model=list[out.Roll])
def rolls(db: DB):
    stmt = select(PhotoRoll).where(PhotoRoll.visibility == "public").order_by(
        PhotoRoll.shot_date.desc().nulls_last(), PhotoRoll.id.desc())
    return vis.roll_views(db, db.scalars(stmt).all())


def year_bounds(year):
    return datetime(year, 1, 1, tzinfo=LOCAL), datetime(year + 1, 1, 1, tzinfo=LOCAL)


@router.get("/photos", response_model=out.Page[out.Photo], response_model_exclude_unset=True)
def photos(db: DB, roll_slug: str = "", series: str = "", year: Year = None,
           focal: str = "", color: str = "", page: PageNumber = 1, page_size: PageSize = 24):
    stmt = vis.photos()
    if roll_slug:
        stmt = stmt.where(Photo.roll.has(PhotoRoll.slug == roll_slug)).order_by(Photo.sort_order)
    if series:
        stmt = stmt.where(Photo.series_tag == series)
    if year:
        start, end = year_bounds(year)
        stmt = stmt.where(Photo.shot_at >= start, Photo.shot_at < end)
    if focal:
        stmt = stmt.where(Photo.media.has(or_(
            MediaAsset.exif_public["focal_length"].as_string().in_([focal, focal + "mm"]),
            MediaAsset.exif_public["lens"].as_string().icontains(focal, autoescape=True))))
    if color:
        stmt = stmt.where(Photo.media.has(MediaAsset.dominant_color == color))
    return paginate(db, stmt.order_by(Photo.shot_at.desc(), Photo.id.desc()), page, page_size, vis.photo_view)


@router.get("/photos/{id}", response_model=out.Photo, response_model_exclude_unset=True)
def photo_detail(id: int, db: DB):
    photo = db.scalar(vis.photos().where(Photo.id == id))
    if not photo:
        raise HTTPException(404, "照片不存在")
    return vis.photo_view(photo)


@router.get("/shelf", response_model=list[out.ShelfItem])
def shelf(db: DB, category: str = "", status: str = ""):
    stmt = select(ShelfItem).options(joinedload(ShelfItem.cover)).where(ShelfItem.visibility == "public")
    if category:
        stmt = stmt.where(ShelfItem.category == category)
    if status:
        stmt = stmt.where(ShelfItem.status == status)
    return [vis.shelf_view(row) for row in db.scalars(stmt.order_by(ShelfItem.occurred_at.desc(), ShelfItem.id.desc()))]


@router.get("/resources", response_model=list[out.Resource])
def resources(db: DB, category: str = "", status: str = "", pinned: bool | None = None):
    stmt = select(Resource).where(Resource.visibility == "public")
    if category:
        stmt = stmt.where(Resource.category == category)
    if status:
        stmt = stmt.where(Resource.status == status)
    if pinned is not None:
        stmt = stmt.where(Resource.is_pinned == pinned)
    return db.scalars(stmt.order_by(Resource.is_pinned.desc(), Resource.id.desc())).all()


@router.get("/drops/pickup/{code}", response_model=out.Pickup)
def pickup(code: str, request: Request, db: DB):
    return drops.pickup(db, request, code)


@router.get("/drops/pickup/{code}/file")
def pickup_file(code: str, request: Request, db: DB):
    return drops.pickup(db, request, code, file=True)


@router.get("/search", response_model=out.Search)
def public_search(db: DB, q: Annotated[str, Query(min_length=1, max_length=200)]):
    return search(db, q)


@router.get("/calendar", response_model=list[out.CalendarProjection])
def calendar(db: DB):
    return [out.CalendarProjection(public_title=item.public_title, public_summary=item.public_summary)
            for item in calendar_items(db)]


@router.get("/timeline", response_model=out.Timeline)
def timeline(db: DB, year: Year = None, month: Annotated[int | None, Query(ge=1, le=12)] = None,
             on_day: date | None = None):
    at = now()
    today = vis.local_day(at)
    start, end = year_bounds(year or today.year)
    target = month or today.month
    counts, days, film = Counter(), defaultdict(list), []

    entry_days = {}

    def add(day, kind, title, summary, route, count=True, **style):
        if count:
            counts[day] += 1
        if day.month == target:
            days[day.isoformat()].append(out.Event(kind=kind, title=title, summary=summary, route=route, **style))

    stmt = (select(Entry).where(vis.public_entries(), vis.unlocked(at), Entry.occurred_at >= start, Entry.occurred_at < end)
            .options(defer(Entry.content_md), defer(Entry.draft_content_md)).order_by(Entry.occurred_at, Entry.id))
    for entry in db.scalars(stmt):
        day, route = vis.local_day(entry.occurred_at), vis.entry_route(entry)
        entry_days[entry.id] = day
        badge = entry.extra_meta.get("badge")
        add(day, "entry", entry.title, entry.summary, route, badge=badge if isinstance(badge, str) else "")
        if entry.featured_in_film:
            cover = entry.cover
            film.append(out.Frame(id=f"entry-{entry.id}", kind="entry", date=day, station_id=entry.station_id,
                                  title=entry.title, caption=entry.summary, route=route,
                                  image_url=storage.url(cover.display_key) if cover and cover.visibility == "public" else None))
    stmt = vis.photos().where(Photo.shot_at >= start, Photo.shot_at < end).order_by(Photo.shot_at, Photo.id)
    for photo in db.scalars(stmt):
        day, route = vis.local_day(photo.shot_at), vis.photo_route(photo)
        title = photo.title or (photo.roll.title if photo.roll else "照片")
        add(day, "photo", title, photo.back_note, route)
        if photo.featured_in_film:
            film.append(out.Frame(id=f"photo-{photo.id}", kind="photo", date=day, station_id="darkroom",
                                  title=title, caption=photo.back_note, route=route,
                                  image_url=storage.url(photo.media.display_key)))
    upcoming = calendar_events(db, start.year, today, entry_days, add)
    return out.Timeline(heatmap=[out.Heat(date=d, count=counts[d]) for d in sorted(counts)],
                        upcoming=upcoming, on_this_day=on_this_day(db, on_day or today, at),
                        month_days=days, filmstrip=sorted(film, key=lambda item: item.date))


@media_router.get("/media/public/{path:path}", include_in_schema=False)
def public_media(path: str, db: DB):
    asset = db.scalar(select(MediaAsset).where(MediaAsset.visibility == "public",
                      or_(MediaAsset.thumb_key == path, MediaAsset.display_key == path)))
    if not asset or not path.startswith(("thumb/", "display/")) or not vis.may_serve(db, asset):
        raise HTTPException(404, "文件不存在")
    return storage.serve(path, "image/webp")
