"""v2 schema

Revision ID: 0001
Revises:
Create Date: 2026-12-19 12:19:38.933846

"""
from typing import Sequence, Union

from alembic import context, op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0001'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    existing = set() if context.is_offline_mode() else set(sa.inspect(op.get_bind()).get_table_names())
    # v1 used create_all without a revision table. Preserve existing rows.
    for table, additions in {
        "resources": {"is_pinned": False, "icon_key": ""},
        "calendar_items": {"color_key": "", "icon_key": "", "repeat_rule": "none",
                           "is_pinned": False, "public_countdown": False},
    }.items():
        if table in existing:
            columns = {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}
            for key, default in additions.items():
                if key not in columns:
                    boolean = default is False
                    op.add_column(table, sa.Column(key, sa.Boolean() if boolean else sa.String(),
                                                 nullable=False, server_default=sa.false() if boolean else default))

    if 'drop_items' not in existing:
        op.create_table('drop_items',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('kind', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('content_text', sa.String(), nullable=False),
            sa.Column('file_name', sa.String(), nullable=False),
            sa.Column('mime_type', sa.String(), nullable=False),
            sa.Column('size_bytes', sa.Integer(), nullable=False),
            sa.Column('object_key', sa.String(), nullable=True),
            sa.Column('pickup_code', sa.String(), nullable=True),
            sa.Column('expires_at', sa.DateTime(), nullable=True),
            sa.Column('burn_after_read', sa.Boolean(), nullable=False),
            sa.Column('download_count', sa.Integer(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.CheckConstraint("kind IN ('text','file')"),
            sa.PrimaryKeyConstraint('id')
        )
        with op.batch_alter_table('drop_items', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_drop_items_expires_at'), ['expires_at'], unique=False)
            batch_op.create_index(batch_op.f('ix_drop_items_pickup_code'), ['pickup_code'], unique=True)

    if 'media_assets' not in existing:
        op.create_table('media_assets',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('object_key', sa.String(), nullable=False),
            sa.Column('thumb_key', sa.String(), nullable=False),
            sa.Column('display_key', sa.String(), nullable=False),
            sa.Column('storage_provider', sa.String(), nullable=False),
            sa.Column('usage_type', sa.String(), nullable=False),
            sa.Column('mime_type', sa.String(), nullable=False),
            sa.Column('size_bytes', sa.Integer(), nullable=False),
            sa.Column('width', sa.Integer(), nullable=False),
            sa.Column('height', sa.Integer(), nullable=False),
            sa.Column('exif_public', sa.JSON(), nullable=False),
            sa.Column('dominant_color', sa.String(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('visibility', sa.String(), nullable=False),
            sa.CheckConstraint("visibility IN ('public','private')"),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('display_key'),
            sa.UniqueConstraint('object_key'),
            sa.UniqueConstraint('thumb_key')
        )
        with op.batch_alter_table('media_assets', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_media_assets_dominant_color'), ['dominant_color'], unique=False)
            batch_op.create_index(batch_op.f('ix_media_assets_visibility'), ['visibility'], unique=False)

    if 'photo_rolls' not in existing:
        op.create_table('photo_rolls',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('slug', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('description', sa.String(), nullable=False),
            sa.Column('shot_date', sa.Date(), nullable=True),
            sa.Column('location', sa.String(), nullable=False),
            sa.Column('cover_photo_id', sa.Integer(), nullable=True),
            sa.Column('first_published_at', sa.DateTime(), nullable=True),
            sa.Column('visibility', sa.String(), nullable=False),
            sa.CheckConstraint("visibility IN ('public','private')"),
            sa.ForeignKeyConstraint(['cover_photo_id'], ['photos.id'], name='fk_roll_cover', ondelete='SET NULL', use_alter=True),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('slug')
        )
        with op.batch_alter_table('photo_rolls', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_photo_rolls_cover_photo_id'), ['cover_photo_id'], unique=False)
            batch_op.create_index(batch_op.f('ix_photo_rolls_first_published_at'), ['first_published_at'], unique=False)
            batch_op.create_index(batch_op.f('ix_photo_rolls_visibility'), ['visibility'], unique=False)

    if 'resources' not in existing:
        op.create_table('resources',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('name', sa.String(), nullable=False),
            sa.Column('url_scheme', sa.String(), nullable=False),
            sa.Column('url_target', sa.String(), nullable=False),
            sa.Column('category', sa.String(), nullable=False),
            sa.Column('my_take', sa.String(), nullable=False),
            sa.Column('tips', sa.String(), nullable=False),
            sa.Column('status', sa.String(), nullable=False),
            sa.Column('is_pinned', sa.Boolean(), nullable=False),
            sa.Column('icon_key', sa.String(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('first_published_at', sa.DateTime(), nullable=True),
            sa.Column('visibility', sa.String(), nullable=False),
            sa.CheckConstraint("visibility IN ('public','private')"),
            sa.PrimaryKeyConstraint('id')
        )
        with op.batch_alter_table('resources', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_resources_category'), ['category'], unique=False)
            batch_op.create_index(batch_op.f('ix_resources_visibility'), ['visibility'], unique=False)

    if 'tags' not in existing:
        op.create_table('tags',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('name', sa.String(), nullable=False),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('name')
        )

    if 'users' not in existing:
        op.create_table('users',
            sa.Column('id', sa.Integer(), autoincrement=False, nullable=False),
            sa.Column('username', sa.String(), nullable=False),
            sa.Column('password_hash', sa.String(), nullable=False),
            sa.Column('profile_json', sa.JSON(), nullable=False),
            sa.CheckConstraint('id = 1'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('username')
        )

    if 'entries' not in existing:
        op.create_table('entries',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('slug', sa.String(), nullable=False),
            sa.Column('station_id', sa.String(), nullable=False),
            sa.Column('entry_type', sa.String(), nullable=False),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('summary', sa.String(), nullable=False),
            sa.Column('content_md', sa.String(), nullable=False),
            sa.Column('draft_content_md', sa.String(), nullable=True),
            sa.Column('cover_media_id', sa.Integer(), nullable=True),
            sa.Column('maturity', sa.String(), nullable=False),
            sa.Column('publish_status', sa.String(), nullable=False),
            sa.Column('version', sa.Integer(), nullable=False),
            sa.Column('featured_in_film', sa.Boolean(), nullable=False),
            sa.Column('is_pinned', sa.Boolean(), nullable=False),
            sa.Column('unlock_at', sa.DateTime(), nullable=True),
            sa.Column('occurred_at', sa.DateTime(), nullable=False),
            sa.Column('first_published_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.Column('extra_meta', sa.JSON(), nullable=False),
            sa.Column('visibility', sa.String(), nullable=False),
            sa.CheckConstraint("entry_type <> 'vault' OR visibility = 'private'"),
            sa.CheckConstraint("publish_status IN ('draft','published')"),
            sa.CheckConstraint("visibility IN ('public','private')"),
            sa.CheckConstraint('version > 0'),
            sa.ForeignKeyConstraint(['cover_media_id'], ['media_assets.id'], ondelete='RESTRICT'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('slug')
        )
        with op.batch_alter_table('entries', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_entries_cover_media_id'), ['cover_media_id'], unique=False)
            batch_op.create_index(batch_op.f('ix_entries_entry_type'), ['entry_type'], unique=False)
            batch_op.create_index(batch_op.f('ix_entries_occurred_at'), ['occurred_at'], unique=False)
            batch_op.create_index(batch_op.f('ix_entries_visibility'), ['visibility'], unique=False)
            batch_op.create_index('ix_feed', ['visibility', 'publish_status', 'station_id', 'first_published_at'], unique=False)

    if 'photos' not in existing:
        op.create_table('photos',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('media_id', sa.Integer(), nullable=False),
            sa.Column('roll_id', sa.Integer(), nullable=True),
            sa.Column('sort_order', sa.Integer(), nullable=False),
            sa.Column('series_tag', sa.String(), nullable=False),
            sa.Column('back_note', sa.String(), nullable=False),
            sa.Column('shot_at', sa.DateTime(), nullable=False),
            sa.Column('first_published_at', sa.DateTime(), nullable=True),
            sa.Column('featured_in_film', sa.Boolean(), nullable=False),
            sa.Column('visibility', sa.String(), nullable=False),
            sa.CheckConstraint("visibility IN ('public','private')"),
            sa.ForeignKeyConstraint(['media_id'], ['media_assets.id'], ondelete='RESTRICT'),
            sa.ForeignKeyConstraint(['roll_id'], ['photo_rolls.id'], ondelete='RESTRICT'),
            sa.PrimaryKeyConstraint('id')
        )
        with op.batch_alter_table('photos', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_photos_media_id'), ['media_id'], unique=False)
            batch_op.create_index(batch_op.f('ix_photos_series_tag'), ['series_tag'], unique=False)
            batch_op.create_index(batch_op.f('ix_photos_shot_at'), ['shot_at'], unique=False)
            batch_op.create_index(batch_op.f('ix_photos_visibility'), ['visibility'], unique=False)
            batch_op.create_index('ix_roll_order', ['roll_id', 'sort_order'], unique=False)

        if op.get_bind().dialect.name == "postgresql":
            op.create_foreign_key("fk_roll_cover", "photo_rolls", "photos", ["cover_photo_id"], ["id"],
                                  ondelete="SET NULL")

    if 'sessions' not in existing:
        op.create_table('sessions',
            sa.Column('token_hash', sa.String(), nullable=False),
            sa.Column('user_id', sa.Integer(), nullable=False),
            sa.Column('created_at', sa.DateTime(), nullable=False),
            sa.Column('expires_at', sa.DateTime(), nullable=False),
            sa.Column('revoked_at', sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('token_hash')
        )
        with op.batch_alter_table('sessions', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_sessions_expires_at'), ['expires_at'], unique=False)
            batch_op.create_index(batch_op.f('ix_sessions_user_id'), ['user_id'], unique=False)

    if 'shelf_items' not in existing:
        op.create_table('shelf_items',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('category', sa.String(), nullable=False),
            sa.Column('creator', sa.String(), nullable=False),
            sa.Column('status', sa.String(), nullable=False),
            sa.Column('rating', sa.Integer(), nullable=False),
            sa.Column('comment', sa.String(), nullable=False),
            sa.Column('cover_url', sa.String(), nullable=False),
            sa.Column('cover_media_id', sa.Integer(), nullable=True),
            sa.Column('accent_color', sa.String(), nullable=False),
            sa.Column('occurred_at', sa.Date(), nullable=False),
            sa.Column('updated_at', sa.DateTime(), nullable=False),
            sa.Column('visibility', sa.String(), nullable=False),
            sa.CheckConstraint("category IN ('movie','anime','book','game','music','other')"),
            sa.CheckConstraint("status IN ('favorite','doing','done','wishlist')"),
            sa.CheckConstraint("visibility IN ('public','private')"),
            sa.CheckConstraint('rating BETWEEN 1 AND 5'),
            sa.ForeignKeyConstraint(['cover_media_id'], ['media_assets.id'], ondelete='SET NULL'),
            sa.PrimaryKeyConstraint('id')
        )
        with op.batch_alter_table('shelf_items', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_shelf_items_cover_media_id'), ['cover_media_id'], unique=False)
            batch_op.create_index(batch_op.f('ix_shelf_items_visibility'), ['visibility'], unique=False)

    if 'calendar_items' not in existing:
        op.create_table('calendar_items',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(), nullable=False),
            sa.Column('kind', sa.String(), nullable=False),
            sa.Column('color_key', sa.String(), nullable=False),
            sa.Column('icon_key', sa.String(), nullable=False),
            sa.Column('repeat_rule', sa.String(), nullable=False),
            sa.Column('is_pinned', sa.Boolean(), nullable=False),
            sa.Column('public_countdown', sa.Boolean(), nullable=False),
            sa.Column('plan_date', sa.Date(), nullable=False),
            sa.Column('due_date', sa.Date(), nullable=True),
            sa.Column('is_done', sa.Boolean(), nullable=False),
            sa.Column('completed_at', sa.DateTime(), nullable=True),
            sa.Column('first_published_at', sa.DateTime(), nullable=True),
            sa.Column('public_title', sa.String(), nullable=False),
            sa.Column('public_summary', sa.String(), nullable=False),
            sa.Column('source_entry_id', sa.Integer(), nullable=True),
            sa.Column('output_entry_id', sa.Integer(), nullable=True),
            sa.Column('note', sa.String(), nullable=False),
            sa.Column('visibility', sa.String(), nullable=False),
            sa.CheckConstraint("visibility IN ('public','private')"),
            sa.ForeignKeyConstraint(['output_entry_id'], ['entries.id'], ondelete='SET NULL'),
            sa.ForeignKeyConstraint(['source_entry_id'], ['entries.id'], ondelete='SET NULL'),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('output_entry_id')
        )
        with op.batch_alter_table('calendar_items', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_calendar_items_plan_date'), ['plan_date'], unique=False)
            batch_op.create_index(batch_op.f('ix_calendar_items_source_entry_id'), ['source_entry_id'], unique=False)
            batch_op.create_index(batch_op.f('ix_calendar_items_visibility'), ['visibility'], unique=False)

    if 'entry_tags' not in existing:
        op.create_table('entry_tags',
            sa.Column('entry_id', sa.Integer(), nullable=False),
            sa.Column('tag_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['entry_id'], ['entries.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tag_id'], ['tags.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('entry_id', 'tag_id')
        )
        with op.batch_alter_table('entry_tags', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_entry_tags_tag_id'), ['tag_id'], unique=False)

    if 'media_refs' not in existing:
        op.create_table('media_refs',
            sa.Column('entry_id', sa.Integer(), nullable=False),
            sa.Column('media_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['entry_id'], ['entries.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['media_id'], ['media_assets.id'], ondelete='RESTRICT'),
            sa.PrimaryKeyConstraint('entry_id', 'media_id')
        )
        with op.batch_alter_table('media_refs', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_media_refs_media_id'), ['media_id'], unique=False)

    if 'photo_tags' not in existing:
        op.create_table('photo_tags',
            sa.Column('photo_id', sa.Integer(), nullable=False),
            sa.Column('tag_id', sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(['photo_id'], ['photos.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['tag_id'], ['tags.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('photo_id', 'tag_id')
        )
        with op.batch_alter_table('photo_tags', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_photo_tags_tag_id'), ['tag_id'], unique=False)


def downgrade() -> None:
    raise NotImplementedError(
        "0001 基线及 v1 兼容升级迁移不支持破坏性降级，以避免误删历史业务数据；如需回滚请从备份恢复。"
    )
