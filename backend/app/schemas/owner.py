from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, create_model

from app.schemas.public import Exif, Pickup, Profile, Station

Visibility = Literal["public", "private"]
Slug = Annotated[str, Field(pattern=r"^[\p{L}\p{N}_-]{1,160}$")]
Title = Annotated[str, Field(min_length=1, max_length=300)]
Tags = Annotated[list[Annotated[str, Field(min_length=1, max_length=64)]], Field(max_length=50)]
PublicText = Annotated[str, BeforeValidator(lambda value: "" if value is None else value)]


class Write(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)


class ProfileWrite(Profile):
    model_config = ConfigDict(extra="forbid")


class EntryCreate(Write):
    slug: Slug | None = None
    station_id: Station = "library"
    entry_type: Literal["essay", "note", "til", "letter", "project", "vault"] = "note"
    title: Title
    summary: str = ""
    content_md: str = ""
    draft_content_md: str | None = None
    cover_media_id: int | None = None
    maturity: Literal["seed", "growing", "evergreen"] = "seed"
    visibility: Visibility = "private"
    publish_status: Literal["draft", "published"] = "draft"
    featured_in_film: bool = False
    is_pinned: bool = False
    unlock_at: datetime | None = None
    occurred_at: datetime | None = None
    tags: Tags = []
    media_ids: list[int] = []
    extra_meta: dict = {}


class EntryOut(EntryCreate):
    id: int
    slug: str
    version: int
    first_published_at: datetime | None
    updated_at: datetime
    cover_url: str | None
    is_locked: bool
    related: list = []


class RollCreate(Write):
    title: Title
    slug: Slug | None = None
    description: str = ""
    shot_date: date | None = None
    location: str = ""
    cover_photo_id: int | None = None
    visibility: Visibility = "private"


class RollOut(RollCreate):
    id: int
    first_published_at: datetime | None


class PhotoCreate(Write):
    media_id: int
    title: str = ""
    roll_id: int | None = None
    sort_order: int = Field(0, ge=-2147483648, le=2147483647)
    series_tag: str = ""
    back_note: str = ""
    shot_at: datetime | None = None
    featured_in_film: bool = False
    visibility: Visibility = "private"
    tags: Tags = []


class PhotoOut(PhotoCreate):
    id: int
    first_published_at: datetime | None
    thumb_url: str
    display_url: str
    width: int
    height: int
    exif_public: Exif
    dominant_color: str
    effective_public: bool


class CalendarCreate(Write):
    title: Title
    kind: Literal["study", "course", "project", "life", "event", "milestone", "anniversary", "mood"] = "study"
    color_key: Literal["", "amber", "mint", "sky", "violet", "rose", "slate"] = ""
    icon_key: Literal["", "star", "flag", "camera", "book", "coffee", "heart", "cake",
                      "sparkles", "code", "music", "gamepad", "plane"] = ""
    repeat_rule: Literal["none", "yearly"] = "none"
    is_pinned: bool = False
    public_countdown: bool = False
    plan_date: date
    due_date: date | None = None
    is_done: bool = False
    visibility: Visibility = "private"
    public_title: PublicText = ""
    public_summary: PublicText = ""
    source_entry_id: int | None = None
    output_entry_id: int | None = None
    note: str = ""


class CalendarOut(CalendarCreate):
    id: int
    completed_at: datetime | None


class Promote(Write):
    entry_type: Literal["til", "note"] = "til"


def normalize_url(value: str) -> str:
    scheme, target = value.split("://", 1)
    return scheme.lower() + "://" + target


WebURL = Annotated[str, Field(pattern=r"(?i)^https?://\S+$", max_length=4096), AfterValidator(normalize_url)]


class ResourceCreate(Write):
    name: Title
    url: WebURL
    is_pinned: bool = False
    icon_key: str = ""
    category: str = "dev"
    my_take: str = ""
    tips: str = ""
    status: Literal["using", "occasional", "archived"] = "using"
    visibility: Visibility = "private"


class ResourceOut(ResourceCreate):
    id: int
    created_at: datetime


class ShelfCreate(Write):
    title: Title
    category: Literal["movie", "anime", "book", "game", "music", "other"]
    creator: str = ""
    status: Literal["favorite", "doing", "done", "wishlist"] = "favorite"
    rating: int = Field(5, ge=1, le=5)
    comment: str = ""
    cover_url: Literal[""] | WebURL = ""
    cover_media_id: int | None = None
    accent_color: str = ""
    visibility: Visibility = "private"
    occurred_at: date


class ShelfOut(ShelfCreate):
    id: int
    updated_at: datetime


TTL = Annotated[int, Field(ge=1, le=365 * 24 * 100)]


class DropText(Write):
    title: str = Field("", max_length=300)
    content_text: str = Field(min_length=1)
    ttl_hours: TTL | None = None
    generate_code: bool = False
    burn_after_read: bool = False


class DropOut(Pickup):
    id: int
    pickup_code: str | None
    download_count: int
    created_at: datetime


class MediaAssetOut(Write):
    id: int
    usage_type: str
    visibility: Visibility
    mime_type: str
    size_bytes: int
    width: int
    height: int
    thumb_url: str
    display_url: str
    public_display_url: str | None = None
    exif_public: Exif
    dominant_color: str


def partial(model, **extra):
    # 保留原字段的类型及约束，仅允许省略。写入时配合 exclude_unset。
    fields = {}
    for name, field in model.model_fields.items():
        annotation = field.rebuild_annotation()
        if name == "slug":
            annotation = Slug
        if name in ("occurred_at", "shot_at") and model is not ShelfCreate:
            annotation = datetime
        fields[name] = (annotation, None)
    return create_model(model.__name__.replace("Create", "Patch"), __base__=Write, **fields, **extra)


EntryPatch = partial(EntryCreate, expected_version=(Annotated[int, Field(ge=1, strict=True)], ...))
RollPatch = partial(RollCreate)
PhotoPatch = partial(PhotoCreate)
CalendarPatch = partial(CalendarCreate)
ResourcePatch = partial(ResourceCreate)
ShelfPatch = partial(ShelfCreate)
