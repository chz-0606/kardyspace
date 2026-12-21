"""公开响应白名单。任何嵌套对象也必须显式声明。"""
from datetime import date, datetime
from typing import Annotated, Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field

Station = Literal["start", "river", "darkroom", "clock", "library", "tools", "studio"]
T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class Health(BaseModel):
    status: Literal["ok"]
    server_time: datetime


class Now(BaseModel):
    headline: str = ""
    focus: list[str] = []
    updated_at: date = Field(default_factory=date.today)


class Link(BaseModel):
    label: str
    url: Annotated[str, Field(pattern=r"^(https?://|mailto:)\S+$")]
    handle: str = ""


class Tool(BaseModel):
    name: str
    detail: str = ""
    note: str = ""


class Uses(BaseModel):
    category: str
    items: list[Tool]


class CoverConfig(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    enabled: bool = True
    show_ring: bool = False
    show_constellations: bool = True


class Profile(BaseModel):
    name: str = "Kardy"
    tagline: str = ""
    bio: str = ""
    location: str = ""
    links: list[Link] = []
    now: Now = Field(default_factory=Now)
    uses: list[Uses] = []
    cover: CoverConfig = Field(default_factory=CoverConfig)


class Featured(BaseModel):
    kind: Literal["entry", "photo_roll"]
    slug: str
    title: str
    summary: str
    occurred_at: date
    badge: str
    cover_url: str | None


class StationInfo(BaseModel):
    station_id: Station
    public_count: int
    recently_active: bool
    latest_published_at: datetime | None
    featured: Featured | None


class Home(BaseModel):
    now: Now
    stations: list[StationInfo]


class EntrySummary(BaseModel):
    id: int
    slug: str
    station_id: Station
    entry_type: str
    title: str
    summary: str
    cover_url: str | None
    maturity: str | None
    is_locked: bool
    unlock_at: datetime | None
    occurred_at: datetime
    first_published_at: datetime | None
    updated_at: datetime
    tags: list[str]
    extra_meta: dict[Literal["tech_stack", "status", "language", "badge", "repo",
                             "postcard_note", "postcard_location"], str | list[str]]
    content_md: str = ""


class EntryDetail(EntrySummary):
    related: list[EntrySummary]


class Exif(BaseModel):
    camera: str | None = None
    lens: str | None = None
    focal_length: str | None = None
    aperture: str | None = None
    shutter: str | None = None
    iso: str | None = None
    shot_at: str | None = None


class Roll(BaseModel):
    id: int
    slug: str
    title: str
    description: str
    shot_date: date
    location: str
    cover_thumb_url: str | None
    photo_count: int


class Photo(BaseModel):
    id: int
    roll_slug: str | None
    roll_title: str | None
    series_tag: str
    thumb_url: str
    display_url: str
    width: int
    height: int
    exif_public: Exif
    dominant_color: str
    back_note: str
    shot_at: datetime
    featured_in_film: bool


class Resource(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    url: str
    category: str
    my_take: str
    tips: str
    status: str
    is_pinned: bool = False
    icon_key: str = ""


class ShelfItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    category: str
    creator: str
    status: str
    rating: int
    comment: str
    cover_url: str
    accent_color: str
    occurred_at: date


class Pickup(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    kind: Literal["text", "file"]
    title: str
    content_text: str
    file_name: str
    mime_type: str
    size_bytes: int
    expires_at: datetime | None
    burn_after_read: bool
    download_url: str | None = None


class Event(BaseModel):
    kind: Literal["entry", "photo", "milestone", "anniversary"]
    title: str
    summary: str
    route: str
    badge: str = ""
    color_key: str = ""
    icon_key: str = ""


class UpcomingItem(BaseModel):
    id: int
    date: date
    title: str
    summary: str
    kind: Literal["milestone", "anniversary"]
    icon_key: str
    color_key: str
    days_left: int


class OnThisDayItem(BaseModel):
    year: int
    date: date
    kind: Literal["entry", "photo"]
    title: str
    summary: str
    route: str
    thumb_url: str | None


class Frame(BaseModel):
    id: str
    kind: Literal["photo", "entry"]
    date: date
    station_id: Station
    title: str
    caption: str
    image_url: str | None
    route: str


class Heat(BaseModel):
    date: date
    count: int


class Timeline(BaseModel):
    heatmap: list[Heat]
    month_days: dict[str, list[Event]]
    filmstrip: list[Frame]
    upcoming: list[UpcomingItem]
    on_this_day: list[OnThisDayItem]


class CalendarProjection(BaseModel):
    public_title: str
    public_summary: str


class EntryHit(BaseModel):
    slug: str
    title: str
    station_id: Station
    entry_type: str
    route: str
    summary: str


class RollHit(BaseModel):
    slug: str
    title: str
    location: str
    route: str


class ResourceHit(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    my_take: str
    url: str


class Search(BaseModel):
    entries: list[EntryHit]
    rolls: list[RollHit]
    resources: list[ResourceHit]
    shelf: list[ShelfItem]
