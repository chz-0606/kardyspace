from sqlalchemy import or_, select
from sqlalchemy.orm import joinedload

from app.core.database import now
from app.models import CalendarItem, Entry, Photo, PhotoRoll, Resource, ShelfItem, Tag
from app.schemas import public as out
from app.services.visibility import entry_route, public_entries, shelf_view, unlocked


def matches(query, *columns):
    return or_(*(column.icontains(query, autoescape=True) for column in columns))


def search(db, query, owner=False):
    fields = [Entry.title, Entry.summary, Entry.content_md, Entry.slug]
    if owner:
        fields.append(Entry.draft_content_md)
    entries = select(Entry).where(or_(matches(query, *fields), Entry.tags.any(matches(query, Tag.name))))
    rolls = select(PhotoRoll).where(matches(query, PhotoRoll.title, PhotoRoll.description, PhotoRoll.location))
    resources = select(Resource).where(matches(query, Resource.name, Resource.my_take, Resource.tips, Resource.url))
    shelf = select(ShelfItem).options(joinedload(ShelfItem.cover)).where(
        matches(query, ShelfItem.title, ShelfItem.creator, ShelfItem.comment))
    if not owner:
        entries = entries.where(public_entries(), unlocked(now()))
        rolls = rolls.where(PhotoRoll.visibility == "public")
        resources = resources.where(Resource.visibility == "public")
        shelf = shelf.where(ShelfItem.visibility == "public")
    found = db.scalars(entries.order_by(Entry.updated_at.desc()).limit(100)).all()
    found_rolls = db.scalars(rolls.limit(100)).all()
    result = out.Search(
        entries=[out.EntryHit(slug=e.slug, title=e.title, station_id=e.station_id, entry_type=e.entry_type,
                              route=entry_route(e), summary=e.summary) for e in found if e.entry_type != "vault"],
        rolls=[out.RollHit(slug=r.slug, title=r.title, location=r.location, route=f"/darkroom?roll={r.slug}")
               for r in found_rolls],
        resources=[out.ResourceHit.model_validate(r) for r in db.scalars(resources.limit(100))],
        shelf=[shelf_view(row) for row in db.scalars(shelf.limit(100))],
    )
    if not owner:
        return result
    private = result.model_dump()
    private["vault"] = []
    roll_vis = {r.slug: r.visibility for r in found_rolls}
    for rhit in private["rolls"]:
        rhit["visibility"] = roll_vis.get(rhit["slug"], "public")
    hits = {hit["slug"]: hit for hit in private["entries"]}
    for entry in found:
        vault = entry.entry_type == "vault"
        hit = {"title": entry.title, "summary": entry.summary} if vault else hits[entry.slug]
        hit.update(id=entry.id, visibility=entry.visibility, publish_status=entry.publish_status,
                   edit_route=f"/desk/{'vault' if vault else 'write'}?id={entry.id}")
        if vault:
            private["vault"].append(hit)
    private["photos"] = [
        {"id": item.id, "title": item.title or item.series_tag or f"照片 #{item.id}",
         "series_tag": item.series_tag, "route": "/desk/photos"}
        for item in db.scalars(select(Photo).where(matches(query, Photo.title, Photo.back_note, Photo.series_tag)).limit(100))
    ]
    private["calendar"] = [
        {"id": item.id, "title": item.title, "plan_date": item.plan_date.isoformat(), "route": "/desk/calendar"}
        for item in db.scalars(select(CalendarItem).where(
            matches(query, CalendarItem.title, CalendarItem.note, CalendarItem.public_title)).limit(100))
    ]
    return private
