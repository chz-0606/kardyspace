from sqlalchemy import or_, select

from app.core.database import now
from app.models import CalendarItem, Entry, Photo, PhotoRoll, Resource, Tag
from app.schemas import public as out
from app.services.visibility import entry_route, public_entries, unlocked


def matches(query, *columns):
    return or_(*(column.icontains(query, autoescape=True) for column in columns))


def search(db, query, owner=False):
    fields = [Entry.title, Entry.summary, Entry.content_md, Entry.slug]
    if owner:
        fields.append(Entry.draft_content_md)
    entries = select(Entry).where(or_(matches(query, *fields), Entry.tags.any(matches(query, Tag.name))))
    rolls = select(PhotoRoll).where(matches(query, PhotoRoll.title, PhotoRoll.description, PhotoRoll.location))
    resources = select(Resource).where(matches(query, Resource.name, Resource.my_take, Resource.tips, Resource.url))
    if not owner:
        entries = entries.where(public_entries(), unlocked(now()))
        rolls = rolls.where(PhotoRoll.visibility == "public")
        resources = resources.where(Resource.visibility == "public")
    found = db.scalars(entries.order_by(Entry.updated_at.desc()).limit(100)).all()
    result = out.Search(
        entries=[out.EntryHit(slug=e.slug, title=e.title, station_id=e.station_id, entry_type=e.entry_type,
                              route=entry_route(e), summary=e.summary) for e in found if e.entry_type != "vault"],
        rolls=[out.RollHit(slug=r.slug, title=r.title, location=r.location, route=f"/darkroom?roll={r.slug}")
               for r in db.scalars(rolls.limit(100))],
        resources=[out.ResourceHit.model_validate(r) for r in db.scalars(resources.limit(100))],
    )
    if not owner:
        return result
    private = result.model_dump()
    private["vault"] = [{"id": e.id, "title": e.title, "summary": e.summary}
                        for e in found if e.entry_type == "vault"]
    for key, model, columns in (
        ("photos", Photo, [Photo.title, Photo.back_note, Photo.series_tag]),
        ("calendar", CalendarItem, [CalendarItem.title, CalendarItem.note, CalendarItem.public_title]),
    ):
        private[key] = [{"id": item.id, "title": item.title}
                        for item in db.scalars(select(model).where(matches(query, *columns)).limit(100))]
    return private
