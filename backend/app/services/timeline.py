from calendar import monthrange
from datetime import date, timedelta

from sqlalchemy import func, literal, select
from sqlalchemy.orm import defer

from app.models import CalendarItem, Entry, Photo
from app.schemas import public as out
from app.services import visibility as vis
from app.services.storage import storage


def calendar_items(db):
    # 仅查询投影需要的列。Python strip 同时排除制表符和全角空格等。
    c = CalendarItem
    stmt = select(c.id, c.plan_date, c.public_title, c.public_summary, c.first_published_at,
                  c.kind, c.repeat_rule, c.color_key, c.icon_key, c.public_countdown, c.output_entry_id)
    for item in db.execute(stmt.where(c.visibility == "public").order_by(c.plan_date, c.id)):
        if item.public_title.strip():
            yield item


def anniversary(day, year):
    return date(year, day.month, min(day.day, monthrange(year, day.month)[1]))


def calendar_events(db, year, today, entry_days, add):
    upcoming = []
    for item in calendar_items(db):
        yearly = item.repeat_rule == "yearly"
        kind = "anniversary" if item.kind == "anniversary" else "milestone"
        style = dict(color_key=item.color_key, icon_key=item.icon_key)
        day = anniversary(item.plan_date, year) if yearly else item.plan_date
        if day.year == year and day >= item.plan_date:
            add(day, kind, item.public_title, item.public_summary, "/timeline",
                count=entry_days.get(item.output_entry_id) != day, **style)
        if not item.public_countdown:
            continue
        next_day = item.plan_date
        if yearly and next_day < today:
            next_day = anniversary(item.plan_date, today.year)
            if next_day < today:
                next_day = anniversary(item.plan_date, today.year + 1)
        remaining = (next_day - today).days
        if 0 <= remaining <= 365:
            upcoming.append(out.UpcomingItem(id=item.id, date=next_day, kind=kind, title=item.public_title,
                                             summary=item.public_summary, days_left=remaining, **style))
    return sorted(upcoming, key=lambda row: (row.date, row.id))[:6]


def on_this_day(db, reference, at):
    # 时间戳以无时区 UTC 存储。先在库中转东八区，再匹配月日。
    def matches(column):
        if db.get_bind().dialect.name == "sqlite":
            local = func.strftime("%m-%d", func.substr(column, 1, 19), "+8 hours")
        else:
            # 显式绑定为 interval，避免 Timestamp 装饰器把时差按日期写入。
            local = func.to_char(column + literal(timedelta(hours=8)), "MM-DD")
        return local == reference.strftime("%m-%d")

    result = []
    entries = vis.entries().where(vis.unlocked(at), matches(Entry.occurred_at)).options(
        defer(Entry.content_md), defer(Entry.draft_content_md))
    for entry in db.scalars(entries.order_by(Entry.id)):
        day = vis.local_day(entry.occurred_at)
        if day.year < reference.year:
            result.append(out.OnThisDayItem(year=day.year, date=day, kind="entry", title=entry.title,
                          summary=entry.summary, route=vis.entry_route(entry),
                          thumb_url=vis.entry_summary(entry, at).cover_url))
    for photo in db.scalars(vis.photos().where(matches(Photo.shot_at)).order_by(Photo.id)):
        day = vis.local_day(photo.shot_at)
        if day.year < reference.year:
            result.append(out.OnThisDayItem(year=day.year, date=day, kind="photo",
                          title=photo.title or (photo.roll.title if photo.roll else "照片"),
                          summary=photo.back_note, route=vis.photo_route(photo), thumb_url=storage.url(photo.media.thumb_key)))
    return sorted(result, key=lambda row: row.date, reverse=True)
