from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import DateTime, create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy.types import TypeDecorator

from app.core.config import settings

UTC = timezone.utc
LOCAL = timezone(timedelta(hours=8))


def now():
    return datetime.now(UTC)


def utc(value: datetime) -> datetime:
    # 无时区的相机时间和本地表单时间按北京时间解释。
    if value.tzinfo is None:
        value = value.replace(tzinfo=LOCAL)
    return value.astimezone(UTC)


class Timestamp(TypeDecorator):
    """SQLite 丢弃偏移量，故两种数据库都以 UTC 存储，读取时恢复时区。"""
    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return utc(value).replace(tzinfo=None) if value is not None else None

    def process_result_value(self, value, dialect):
        return value.replace(tzinfo=UTC) if value is not None else None


class Base(DeclarativeBase):
    type_annotation_map = {datetime: Timestamp()}


url = make_url(settings.database_url)
if url.drivername in ("postgres", "postgresql"):
    url = url.set(drivername="postgresql+psycopg")

options = {}
if url.get_backend_name() == "sqlite":
    options["connect_args"] = {"check_same_thread": False, "timeout": 15}
    if url.database in (None, "", ":memory:"):
        options["poolclass"] = StaticPool
    else:
        Path(url.database).parent.mkdir(parents=True, exist_ok=True)

def enable_keys(connection, _):
    connection.execute("PRAGMA foreign_keys=ON")


engine = create_engine(url, pool_pre_ping=True, **options)
if engine.dialect.name == "sqlite":
    event.listen(engine, "connect", enable_keys)


SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_db():
    with SessionLocal() as db:
        yield db


def create_tables():
    import app.models  # noqa: F401 注册全部映射
    Base.metadata.create_all(engine)
