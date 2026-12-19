"""只声明数据库关系，所有公开字段投影集中在服务层。"""
from datetime import date, datetime

from sqlalchemy import JSON, CheckConstraint, Column, ForeignKey, Index, Integer, Table
from sqlalchemy.ext.hybrid import hybrid_property
from sqlalchemy.orm import Mapped, mapped_column as col, relationship
from sqlalchemy.types import TypeDecorator

from app.core.database import Base, now


class ProfileData(TypeDecorator):
    """名片外链按协议和目标拆存。API 层仍使用标准链接字符串。"""
    impl = JSON
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if not value or not value.get("links"):
            return value
        links = []
        for item in value["links"]:
            fields = item.copy()
            fields["scheme"], fields["target"] = fields.pop("url").split(":", 1)
            links.append(fields)
        return {**value, "links": links}

    def process_result_value(self, value, dialect):
        if not value or not value.get("links"):
            return value
        links = []
        for item in value["links"]:
            fields = item.copy()
            fields["url"] = fields.pop("scheme") + ":" + fields.pop("target")
            links.append(fields)
        return {**value, "links": links}


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("id = 1"),)
    id: Mapped[int] = col(primary_key=True, default=1, autoincrement=False)
    username: Mapped[str] = col(unique=True)
    password_hash: Mapped[str]
    profile_json: Mapped[dict] = col(ProfileData(), default=dict)


class Session(Base):
    __tablename__ = "sessions"
    token_hash: Mapped[str] = col(primary_key=True)
    user_id: Mapped[int] = col(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = col(default=now)
    expires_at: Mapped[datetime] = col(index=True)
    revoked_at: Mapped[datetime | None]


class Visible:
    visibility: Mapped[str] = col(default="private", index=True)

    @classmethod
    def visibility_check(cls):
        return CheckConstraint("visibility IN ('public','private')")


class MediaAsset(Visible, Base):
    __tablename__ = "media_assets"
    __table_args__ = (Visible.visibility_check(),)
    id: Mapped[int] = col(primary_key=True)
    object_key: Mapped[str] = col(unique=True)
    thumb_key: Mapped[str] = col(unique=True)
    display_key: Mapped[str] = col(unique=True)
    storage_provider: Mapped[str] = col(default="local")
    usage_type: Mapped[str] = col(default="photo")
    mime_type: Mapped[str]
    size_bytes: Mapped[int]
    width: Mapped[int]
    height: Mapped[int]
    exif_public: Mapped[dict] = col(JSON, default=dict)
    dominant_color: Mapped[str] = col(index=True)
    created_at: Mapped[datetime] = col(default=now)


class Tag(Base):
    __tablename__ = "tags"
    id: Mapped[int] = col(primary_key=True)
    name: Mapped[str] = col(unique=True)


def junction(name, left, right, deletion="CASCADE"):
    targets = {"photo": "photos.id", "entry": "entries.id", "tag": "tags.id", "media": "media_assets.id"}
    return Table(
        name, Base.metadata,
        Column(left + "_id", Integer, ForeignKey(targets[left], ondelete="CASCADE"), primary_key=True),
        Column(right + "_id", Integer, ForeignKey(targets[right], ondelete=deletion), primary_key=True, index=True),
    )


entry_tags = junction("entry_tags", "entry", "tag")
photo_tags = junction("photo_tags", "photo", "tag")
media_refs = junction("media_refs", "entry", "media", "RESTRICT")


class Entry(Visible, Base):
    __tablename__ = "entries"
    __table_args__ = (
        Visible.visibility_check(),
        CheckConstraint("entry_type <> 'vault' OR visibility = 'private'"),
        CheckConstraint("publish_status IN ('draft','published')"),
        CheckConstraint("version > 0"),
        Index("ix_feed", "visibility", "publish_status", "station_id", "first_published_at"),
    )
    id: Mapped[int] = col(primary_key=True)
    slug: Mapped[str] = col(unique=True)
    station_id: Mapped[str]
    entry_type: Mapped[str] = col(index=True)
    title: Mapped[str]
    summary: Mapped[str] = col(default="")
    content_md: Mapped[str] = col(default="")
    draft_content_md: Mapped[str | None]
    cover_media_id: Mapped[int | None] = col(ForeignKey("media_assets.id", ondelete="RESTRICT"), index=True)
    maturity: Mapped[str] = col(default="seed")
    publish_status: Mapped[str] = col(default="draft")
    version: Mapped[int] = col(default=1)
    featured_in_film: Mapped[bool] = col(default=False)
    is_pinned: Mapped[bool] = col(default=False)
    unlock_at: Mapped[datetime | None]
    occurred_at: Mapped[datetime] = col(default=now, index=True)
    first_published_at: Mapped[datetime | None]
    updated_at: Mapped[datetime] = col(default=now, onupdate=now)
    extra_meta: Mapped[dict] = col(JSON, default=dict)
    tags: Mapped[list[Tag]] = relationship(secondary=entry_tags, passive_deletes=True, order_by=Tag.name)
    media: Mapped[list[MediaAsset]] = relationship(secondary=media_refs, passive_deletes=True)
    cover: Mapped[MediaAsset | None] = relationship()


class PhotoRoll(Visible, Base):
    __tablename__ = "photo_rolls"
    __table_args__ = (Visible.visibility_check(),)
    id: Mapped[int] = col(primary_key=True)
    slug: Mapped[str] = col(unique=True)
    title: Mapped[str]
    description: Mapped[str] = col(default="")
    shot_date: Mapped[date | None]
    location: Mapped[str] = col(default="")
    cover_photo_id: Mapped[int | None] = col(ForeignKey(
        "photos.id", name="fk_roll_cover", ondelete="SET NULL", use_alter=True), index=True)
    first_published_at: Mapped[datetime | None] = col(index=True)


class Photo(Visible, Base):
    __tablename__ = "photos"
    __table_args__ = (Visible.visibility_check(), Index("ix_roll_order", "roll_id", "sort_order"))
    id: Mapped[int] = col(primary_key=True)
    title: Mapped[str] = col(default="")
    media_id: Mapped[int] = col(ForeignKey("media_assets.id", ondelete="RESTRICT"), index=True)
    # 禁止删除仍有照片的胶卷，避免私密胶卷删掉后照片自动公开。
    roll_id: Mapped[int | None] = col(ForeignKey("photo_rolls.id", ondelete="RESTRICT"))
    sort_order: Mapped[int] = col(default=0)
    series_tag: Mapped[str] = col(default="", index=True)
    back_note: Mapped[str] = col(default="")
    shot_at: Mapped[datetime] = col(default=now, index=True)
    first_published_at: Mapped[datetime | None]
    featured_in_film: Mapped[bool] = col(default=False)
    media: Mapped[MediaAsset] = relationship()
    roll: Mapped[PhotoRoll | None] = relationship(foreign_keys=[roll_id])
    tags: Mapped[list[Tag]] = relationship(secondary=photo_tags, passive_deletes=True, order_by=Tag.name)


class CalendarItem(Visible, Base):
    __tablename__ = "calendar_items"
    __table_args__ = (Visible.visibility_check(),)
    id: Mapped[int] = col(primary_key=True)
    title: Mapped[str]
    kind: Mapped[str] = col(default="study")
    color_key: Mapped[str] = col(default="")
    icon_key: Mapped[str] = col(default="")
    repeat_rule: Mapped[str] = col(default="none")
    is_pinned: Mapped[bool] = col(default=False)
    public_countdown: Mapped[bool] = col(default=False)
    plan_date: Mapped[date] = col(index=True)
    due_date: Mapped[date | None]
    is_done: Mapped[bool] = col(default=False)
    completed_at: Mapped[datetime | None]
    first_published_at: Mapped[datetime | None]
    public_title: Mapped[str] = col(default="")
    public_summary: Mapped[str] = col(default="")
    source_entry_id: Mapped[int | None] = col(ForeignKey("entries.id", ondelete="SET NULL"), index=True)
    output_entry_id: Mapped[int | None] = col(ForeignKey("entries.id", ondelete="SET NULL"), unique=True)
    note: Mapped[str] = col(default="")


class Resource(Visible, Base):
    __tablename__ = "resources"
    __table_args__ = (Visible.visibility_check(),)
    id: Mapped[int] = col(primary_key=True)
    name: Mapped[str]
    url_scheme: Mapped[str]
    url_target: Mapped[str]

    @hybrid_property
    def url(self):
        return self.url_scheme + "://" + self.url_target

    @url.setter
    def url(self, value):
        self.url_scheme, self.url_target = value.split("://", 1)

    category: Mapped[str] = col(default="", index=True)
    my_take: Mapped[str] = col(default="")
    tips: Mapped[str] = col(default="")
    status: Mapped[str] = col(default="using")
    is_pinned: Mapped[bool] = col(default=False)
    icon_key: Mapped[str] = col(default="")
    created_at: Mapped[datetime] = col(default=now)
    first_published_at: Mapped[datetime | None]


class ShelfItem(Visible, Base):
    __tablename__ = "shelf_items"
    __table_args__ = (
        Visible.visibility_check(),
        CheckConstraint("category IN ('movie','anime','book','game','music','other')"),
        CheckConstraint("status IN ('favorite','doing','done','wishlist')"),
        CheckConstraint("rating BETWEEN 1 AND 5"),
    )
    id: Mapped[int] = col(primary_key=True)
    title: Mapped[str]
    category: Mapped[str]
    creator: Mapped[str] = col(default="")
    status: Mapped[str] = col(default="favorite")
    rating: Mapped[int] = col(default=5)
    comment: Mapped[str] = col(default="")
    cover_url: Mapped[str] = col(default="")
    cover_media_id: Mapped[int | None] = col(ForeignKey("media_assets.id", ondelete="SET NULL"), index=True)
    cover: Mapped[MediaAsset | None] = relationship()
    accent_color: Mapped[str] = col(default="")
    occurred_at: Mapped[date]
    updated_at: Mapped[datetime] = col(default=now, onupdate=now)


class DropItem(Base):
    __tablename__ = "drop_items"
    __table_args__ = (CheckConstraint("kind IN ('text','file')"),)
    id: Mapped[int] = col(primary_key=True)
    kind: Mapped[str]
    title: Mapped[str] = col(default="")
    content_text: Mapped[str] = col(default="")
    file_name: Mapped[str] = col(default="")
    mime_type: Mapped[str] = col(default="")
    size_bytes: Mapped[int] = col(default=0)
    object_key: Mapped[str | None]
    pickup_code: Mapped[str | None] = col(unique=True, index=True)
    expires_at: Mapped[datetime | None] = col(index=True)
    burn_after_read: Mapped[bool] = col(default=False)
    download_count: Mapped[int] = col(default=0)
    created_at: Mapped[datetime] = col(default=now)
