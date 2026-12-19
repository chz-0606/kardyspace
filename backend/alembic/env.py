from logging.config import fileConfig

from alembic import context

from app.core.database import Base, Timestamp, engine
from app.models import ProfileData

config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name, disable_existing_loggers=False)


def render_item(kind, obj, autogen_context):
    # 版本文件只记录物理类型，不依赖后续可能变化的应用模型。
    if kind == "type" and isinstance(obj, Timestamp):
        return "sa.DateTime()"
    if kind == "type" and isinstance(obj, ProfileData):
        return "sa.JSON()"
    return False


options = dict(target_metadata=Base.metadata, render_as_batch=engine.dialect.name == "sqlite",
               render_item=render_item)
if context.is_offline_mode():
    context.configure(url=engine.url, literal_binds=True, **options)
    with context.begin_transaction():
        context.run_migrations()
else:
    with engine.connect() as connection:
        context.configure(connection=connection, **options)
        with context.begin_transaction():
            context.run_migrations()
