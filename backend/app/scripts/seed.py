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
from app.models import CalendarItem, Entry, Photo, PhotoRoll, Resource, ShelfItem, Tag, User
from app.schemas.public import CoverConfig
from app.services.media_pipeline import save_media


def init_owner(db):
    if db.get(User, 1):
        return
    password = settings.owner_password.get_secret_value() if settings.owner_password else getpass("站主密码（至少 6 位）：")
    if not 6 <= len(password) <= 512:
        raise SystemExit("密码长度应为 6 至 512 个字符")
    db.add(User(username=settings.owner_username, password_hash=hasher.hash(password),
                profile_json={"name": "Kardy", "tagline": "记录日常、光影与好奇心的个人数字空间",
                              "bio": "喜欢把日常片段、喜欢的电影书单、拍下的光影和顺手小工具装进同一个明亮的角落。",
                              "location": "中国 · 东八区",
                              "cover": CoverConfig().model_dump(mode="json"),
                              "now": {"headline": "打磨个人数字空间，顺手整理今年的日程与私藏清单",
                                      "focus": ["给每一天留一点日程手帐与照片记忆", "整理书影音私藏与常用书签", "写点顺手的小工具"],
                                      "updated_at": now().astimezone(LOCAL).date().isoformat()},
                              "uses": [{"category": "效率与创作", "items": [{"name": "Visual Studio Code", "detail": "日常写作与开发"}]},
                                       {"category": "记录与光影", "items": [{"name": "相机与手机", "detail": "随手留住光线"}]}]}))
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
                        my_take="查阅机器人通信与导航示例", visibility="public", first_published_at=at,
                        is_pinned=True, icon_key="code"))
    if not db.scalar(select(Resource.id).where(Resource.name == "私人阅读清单")):
        db.add(Resource(name="私人阅读清单", url="https://example.org/reading", category="reading",
                        visibility="private", is_pinned=True, icon_key="book"))
    if not db.scalar(select(CalendarItem.id).where(CalendarItem.title == "导航复盘计划")):
        db.add(CalendarItem(title="导航复盘计划", plan_date=day.date(), visibility="public", first_published_at=at,
                            public_title="完成导航实验", public_summary="记录路径规划效果", note="私人调试笔记",
                            color_key="sky", icon_key="code"))
    if not db.scalar(select(CalendarItem.id).where(CalendarItem.title == "建站纪念")):
        db.add(CalendarItem(title="建站纪念", kind="anniversary", plan_date=date(2024, 12, 31),
                            visibility="public", first_published_at=at, public_title="小站生日",
                            color_key="amber", icon_key="cake", repeat_rule="yearly",
                            is_pinned=True, public_countdown=True))
    for category, title, creator, color in (
        ("movie", "星际穿越", "克里斯托弗·诺兰", "#335877"),
        ("anime", "虫师", "漆原友纪", "#54856b"),
        ("game", "风之旅人", "thatgamecompany", "#b46f39"),
        ("book", "看不见的城市", "伊塔洛·卡尔维诺", "#6a588a"),
    ):
        if not db.scalar(select(ShelfItem.id).where(ShelfItem.title == title, ShelfItem.category == category)):
            db.add(ShelfItem(title=title, category=category, creator=creator, accent_color=color,
                             occurred_at=day.date(), visibility="public"))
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
