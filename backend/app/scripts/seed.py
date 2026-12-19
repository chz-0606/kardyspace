"""python -m app.scripts.seed [--owner-only]，重复运行不重置密码。"""
import argparse
from datetime import date, datetime, timedelta
from getpass import getpass
from io import BytesIO

from PIL import Image, ImageDraw
from sqlalchemy import select

from app.core.config import settings
from app.core.database import LOCAL, SessionLocal, create_tables, now
from app.core.security import hasher
from app.models import CalendarItem, Entry, Photo, PhotoRoll, Resource, Tag, User
from app.services.media_pipeline import save_media


def init_owner(db):
    if db.get(User, 1):
        return
    password = settings.owner_password.get_secret_value() if settings.owner_password else getpass("站主密码（至少 12 位）：")
    if not 12 <= len(password) <= 512:
        raise SystemExit("密码长度应为 12 至 512 个字符")
    db.add(User(username=settings.owner_username, password_hash=hasher.hash(password),
                profile_json={"name": "Kardy", "tagline": "用代码与快门记录日常", "bio": "摄影、机器人与学习笔记。",
                              "now": {"headline": "调试 Ros2Demo", "focus": ["ROS 2", "摄影"],
                                      "updated_at": now().astimezone(LOCAL).date().isoformat()},
                              "uses": [{"category": "开发", "items": [{"name": "Python", "detail": "自动化"}]}]}))
    db.commit()


def demo_photo(db, index):
    # 本地生成不同画幅的样片，走正式压图流程，无网络依赖。
    size = [(2200, 1200), (1200, 1800), (2400, 900)][index]
    image = Image.new("RGB", size, ["#6ba7dc", "#edaa66", "#73ab87"][index])
    w, h = size
    canvas = ImageDraw.Draw(image)
    canvas.ellipse((w * .2, h * .2, w * .2 + h * .25, h * .45), fill="#fff4cf")
    canvas.polygon([(0, h), (w * .4, h * .53), (w * .6, h * .85), (w, h * .4), (w, h)], fill="#203944")
    stream = BytesIO()
    image.save(stream, "JPEG", quality=92)
    stream.seek(0)
    return save_media(db, stream, "photo", "public")


def demo(db, count):
    at = now()
    day = datetime(2026, 12, 18, 12, tzinfo=LOCAL)
    records = [
        ("winter-river", "river", "essay", "冬日河堤", day),
        ("clock-note", "library", "note", "时间戳与跨年归档", day),
        ("til-utc", "library", "til", "TIL · UTC 入库", day),
        ("new-year", "river", "essay", "新年第一班车", datetime(2025, 1, 1, tzinfo=LOCAL)),
        ("last-day", "river", "essay", "年末的最后一卷", datetime(2024, 12, 31, tzinfo=LOCAL)),
        ("future-letter", "river", "letter", "给未来的自己", day),
        ("open-letter", "river", "letter", "去年寄出的信", day - timedelta(days=365)),
        ("ros2demo", "studio", "project", "Ros2Demo", day),
        ("private-box", "library", "vault", "私密备忘", day),
    ]
    records.extend((f"til-{i}", "library", "til", f"无图 TIL #{i}", day - timedelta(days=i * 9 + 1))
                   for i in range(count))
    existing = set(db.scalars(select(Entry.slug)))
    tag = db.scalar(select(Tag).where(Tag.name == "学习")) or Tag(name="学习")
    for slug, station, kind, title, occurred in records:
        if slug in existing:
            continue
        unlock = None
        if kind == "letter":
            unlock = at + timedelta(days=365) if slug == "future-letter" else at - timedelta(days=1)
        text = {"future-letter": "封存暗号：白榆", "ros2demo": "用 ROS 2 记录机器人定位与导航实验。",
                "til-utc": "用 UTC 保存时间，显示时换算为当地日期。"}.get(slug, f"{title} · 现场记录")
        db.add(Entry(slug=slug, station_id=station, entry_type=kind, title=title, summary=text,
                     content_md=f"## {title}\n\n{text}", occurred_at=occurred, unlock_at=unlock,
                     first_published_at=at if kind != "vault" else None, is_pinned=kind == "project",
                     visibility="private" if kind == "vault" else "public", publish_status="published",
                     tags=[tag] if kind in ("til", "note") else [], featured_in_film=kind != "til",
                     extra_meta={"tech_stack": ["ROS 2", "Python"]} if kind == "project" else {}))
    if not db.scalar(select(PhotoRoll.id).where(PhotoRoll.slug == "river-light")):
        roll = PhotoRoll(slug="river-light", title="河畔的光", location="河堤", shot_date=date(2024, 12, 18),
                         visibility="public", first_published_at=at)
        db.add(roll)
        db.flush()
        for i in range(3):
            media = demo_photo(db, i)
            photo = Photo(roll_id=roll.id, media_id=media.id, sort_order=i, series_tag="河岸",
                          title=f"河畔 {i + 1}", back_note="两年前的散步", featured_in_film=True,
                          visibility="public", shot_at=day.replace(year=2024, hour=12 + i), first_published_at=at)
            db.add(photo)
            db.flush()
            if i == 0:
                roll.cover_photo_id = photo.id
    if not db.scalar(select(Resource.id).where(Resource.name == "ROS 2 Docs")):
        db.add(Resource(name="ROS 2 Docs", url="https://docs.ros.org/", category="robotics",
                        my_take="查阅机器人通信与导航示例", visibility="public", first_published_at=at))
    if not db.scalar(select(CalendarItem.id).where(CalendarItem.title == "导航复盘计划")):
        db.add(CalendarItem(title="导航复盘计划", plan_date=day.date(), visibility="public", first_published_at=at,
                            public_title="完成导航实验", public_summary="记录路径规划效果", note="私人调试笔记"))
    db.commit()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--owner-only", action="store_true")
    parser.add_argument("--til-count", type=int, default=60)
    args = parser.parse_args()
    create_tables()
    with SessionLocal() as db:
        init_owner(db)
        if not args.owner_only:
            demo(db, args.til_count)
    print("初始化完成")


if __name__ == "__main__":
    main()
