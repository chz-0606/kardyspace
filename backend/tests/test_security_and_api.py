"""每个测试用独立的 SQLite 文件与媒体目录，绝不清空开发库。"""
import json
import os
import sqlite3
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image, TiffImagePlugin
from sqlalchemy import create_engine, event, func, select

from app.core import database, security
from app.core.config import settings
from app.main import app
from app.models import DropItem, Entry, MediaAsset, Session, User
from app.scripts.seed import demo
from app.services import drops
from app.services.storage import storage

PASSWORD = "A-test-only-password"
PUBLIC = "/api/public"
OWNER = "/api/owner"
AUTH = "/api/auth"
DEFAULT_COVER = {"enabled": True, "show_ring": False, "show_constellations": True}


@pytest.fixture(scope="session")
def hashed():
    return security.hasher.hash(PASSWORD)


@pytest.fixture
def client(tmp_path, monkeypatch, hashed):
    engine = create_engine("sqlite:///" + (tmp_path / "test.db").as_posix(),
                           connect_args={"check_same_thread": False})
    event.listen(engine, "connect", database.enable_keys)
    monkeypatch.setattr(database, "engine", engine)
    monkeypatch.setitem(database.SessionLocal.kw, "bind", engine)
    monkeypatch.setattr(settings, "auto_create_tables", True)
    monkeypatch.setattr(settings, "cookie_secure", False)
    monkeypatch.setattr(settings, "media_dir", tmp_path / "media")
    security.failures.clear()
    drops.failures.clear()
    with TestClient(app) as http:
        with database.SessionLocal() as db:
            db.add(User(username="kardy", password_hash=hashed,
                        profile_json={"password_hash": "SECRET", "email": "SECRET"}))
            db.commit()
        yield http
    engine.dispose()


def login(http):
    response = http.post(AUTH + "/login", json={"username": "kardy", "password": PASSWORD})
    assert response.status_code == 200, response.text
    return response


@pytest.fixture
def owner(client):
    client.headers["X-CSRF-Token"] = login(client).json()["csrf_token"]
    return client


def post(http, path, **values):
    response = http.post(OWNER + path, json=values)
    assert response.is_success, response.text
    return response.json()


def patch(http, path, **values):
    response = http.patch(OWNER + path, json=values)
    assert response.is_success, response.text
    return response.json()


def article(http, slug, **overrides):
    values = dict(slug=slug, station_id="river", entry_type="essay", title=slug,
                  visibility="public", publish_status="published", occurred_at="2026-12-18T10:00:00+08:00")
    return post(http, "/entries", **{**values, **overrides})


def test_all_owner_routes_require_session_before_parsing(client):
    routes = [route for route in app.routes if route.path.startswith(OWNER + "/")]
    assert len(routes) >= 25
    for route in routes:
        for method in route.methods:
            response = client.request(method, route.path.replace("{id}", "1"), content=b"{",
                                      headers={"Content-Type": "application/json"})
            assert response.status_code == 401, (method, route.path, response.text)
            assert response.json()["code"] == "UNAUTHORIZED"
    assert client.get(AUTH + "/me").json() == {"authenticated": False, "username": None, "csrf_token": None}
    assert client.post(PUBLIC + "/entries").status_code == 405


def test_sessions_csrf_logout_and_replay(client):
    response = login(client)
    headers = response.headers.get_list("set-cookie")
    assert any("session=" in h and "httponly" in h.lower() and "samesite=lax" in h.lower() for h in headers)
    token = response.json()["csrf_token"]
    assert client.cookies["csrf_token"] == token
    raw = client.cookies["session"]
    assert client.get(AUTH + "/me").json()["csrf_token"] == token
    for route in app.routes:
        if route.path.startswith(OWNER + "/"):
            for method in route.methods - {"GET"}:
                assert client.request(method, route.path.replace("{id}", "1")).status_code == 403
    assert client.post(AUTH + "/logout").status_code == 403
    client.headers["X-CSRF-Token"] = "wrong"
    assert client.delete(OWNER + "/entries/1").status_code == 403
    client.headers["X-CSRF-Token"] = token
    assert client.get(OWNER + "/entries").status_code == 200
    assert client.post(AUTH + "/logout").json() == {"ok": True}
    assert "session" not in client.cookies and "csrf_token" not in client.cookies
    client.cookies.set("session", raw)
    assert client.get(OWNER + "/entries").status_code == 401
    with database.SessionLocal() as db:
        session = db.scalar(select(Session))
        assert session.token_hash != raw and session.revoked_at is not None


def test_login_rate_limit(client):
    for _ in range(5):
        assert client.post(AUTH + "/login", json={"username": "kardy", "password": "bad"}).status_code == 401
    assert client.post(AUTH + "/login", json={"username": "kardy", "password": PASSWORD}).status_code == 429


def test_expiration(owner):
    with database.SessionLocal() as db:
        db.scalar(select(Session)).expires_at = database.now() - timedelta(seconds=1)
        db.commit()
    assert owner.get(OWNER + "/photos").status_code == 401


def test_profile_and_home_whitelist(owner):
    assert "SECRET" not in owner.get(PUBLIC + "/profile").text
    assert owner.put(OWNER + "/profile", json={"password_hash": "fake"}).status_code == 422
    links = [{"label": "Example", "url": "https://example.org/", "handle": "@demo"}]
    response = owner.put(OWNER + "/profile", json={"name": "Kardy", "links": links,
                                                  "now": {"headline": "Hello", "focus": ["ROS"]}})
    assert response.status_code == 200
    assert owner.get(PUBLIC + "/profile").json()["links"] == links
    home = owner.get(PUBLIC + "/home").json()
    assert len(home["stations"]) == 7 and home["now"]["headline"] == "Hello"
    assert owner.get(PUBLIC + "/health").json()["status"] == "ok"


def test_legacy_profile_cover_defaults(client):
    response = client.get(PUBLIC + "/profile")
    assert response.status_code == 200
    assert response.json()["cover"] == DEFAULT_COVER


def test_profile_cover_persistence_and_export(owner):
    cover = {"enabled": False, "show_ring": True, "show_constellations": False}
    response = owner.put(OWNER + "/profile", json={"cover": cover})
    assert response.status_code == 200
    assert response.json()["cover"] == cover
    assert owner.get(PUBLIC + "/profile").json()["cover"] == cover

    response = owner.put(OWNER + "/profile", json={"tagline": "Hello"})
    assert response.status_code == 200
    profile = owner.get(PUBLIC + "/profile").json()
    assert profile["tagline"] == "Hello"
    assert profile["cover"] == cover
    assert owner.get(OWNER + "/export").json()["profile"]["cover"] == cover


@pytest.mark.parametrize("cover", [
    {"hack": 1}, {"enabled": 1}, {"show_ring": "false"}, {"show_constellations": None}, [],
])
def test_profile_rejects_invalid_cover(owner, cover):
    assert owner.put(OWNER + "/profile", json={"cover": cover}).status_code == 422


def test_locked_letter_and_unlocked_paths(owner):
    future = (database.now() + timedelta(days=1)).isoformat()
    past = (database.now() - timedelta(days=1)).isoformat()
    sealed = article(owner, "sealed", entry_type="letter", unlock_at=future, summary="SECRET",
                     content_md="SECRET", tags=["SECRET"], extra_meta={"status": "SECRET"},
                     is_pinned=True, featured_in_film=True)
    article(owner, "open", entry_type="letter", unlock_at=past, content_md="revealed", featured_in_film=True)
    article(owner, "hidden", visibility="private", content_md="SECRET")
    article(owner, "draft", publish_status="draft", content_md="SECRET")
    listing = owner.get(PUBLIC + "/entries").json()
    assert listing["total"] == 2
    for row in (listing["items"][0], owner.get(PUBLIC + "/entries/sealed").json()):
        assert row["is_locked"] and row["content_md"] == row["summary"] == ""
        assert row["tags"] == [] and row["extra_meta"] == {} and row["cover_url"] is None
    for path in ("/entries", "/entries/open", "/entries/sealed", "/home", "/timeline?year=2026&month=12"):
        response = owner.get(PUBLIC + path)
        assert response.is_success
        assert all(key not in response.text for key in ("SECRET", "draft_content_md", "password_hash"))
    for term in ("sealed", "SECRET"):
        assert owner.get(PUBLIC + "/search", params={"q": term}).json()["entries"] == []
    assert owner.get(OWNER + "/search?q=SECRET").json()["entries"]
    assert owner.get(PUBLIC + "/entries/hidden").status_code == 404
    assert owner.get(PUBLIC + "/entries/draft").status_code == 404
    assert owner.get(PUBLIC + "/entries/open").json()["content_md"] == "revealed"
    film = owner.get(PUBLIC + "/timeline?year=2026&month=12").json()["filmstrip"]
    assert [f["title"] for f in film] == ["open"]
    patch(owner, f"/entries/{sealed['id']}", expected_version=1, unlock_at=past)
    assert owner.get(PUBLIC + "/entries/sealed").json()["content_md"] == "SECRET"


def test_vault_invariants(owner):
    data = {"entry_type": "vault", "title": "Hidden"}
    assert owner.post(OWNER + "/entries", json={**data, "visibility": "public"}).status_code == 400
    row = post(owner, "/entries", **data)
    assert row["visibility"] == "private"
    response = owner.patch(OWNER + f"/entries/{row['id']}", json={"visibility": "public", "expected_version": 1})
    assert response.status_code == 400
    assert owner.get(PUBLIC + "/search?q=Hidden").json()["entries"] == []
    assert owner.get(OWNER + "/search?q=Hidden").json()["vault"][0]["id"] == row["id"]


def test_patch_versions_draft_and_public_filters(owner):
    row = article(owner, "note", content_md="live", tags=["utc"], extra_meta={"note": "SECRET"})
    path = f"/entries/{row['id']}"
    assert owner.patch(OWNER + path, json={"title": "bad"}).status_code == 422
    new = patch(owner, path, expected_version=1, draft_content_md="SECRET")
    assert new["version"] == 2
    assert owner.patch(OWNER + path, json={"expected_version": 1, "title": "collision"}).status_code == 409
    assert owner.get(PUBLIC + "/entries/note").json()["content_md"] == "live"
    assert "SECRET" not in owner.get(PUBLIC + "/entries/note").text
    assert owner.get(PUBLIC + "/entries?station=river&tag=utc&maturity=seed").json()["total"] == 1
    assert owner.get(PUBLIC + "/search?q=SECRET").json()["entries"] == []
    assert owner.get(OWNER + "/search?q=SECRET").json()["entries"]
    patch(owner, path, expected_version=2, publish_status="draft")
    assert owner.get(PUBLIC + "/entries/note").status_code == 404
    assert owner.delete(OWNER + path).is_success


def test_calendar_projection_and_concurrent_promotion(owner):
    source = article(owner, "source", title="SECRET", visibility="private")
    item = post(owner, "/calendar", plan_date="2026-12-18", due_date="2030-01-02", note="SECRET note",
                title="SECRET title", visibility="public", public_title="Shared", public_summary="Done",
                source_entry_id=source["id"])
    path = f"/calendar/{item['id']}"
    with ThreadPoolExecutor(max_workers=2) as pool:
        drafts = list(pool.map(lambda _: post(owner, path + "/promote-draft"), range(2)))
    assert drafts[0]["id"] == drafts[1]["id"] != source["id"]
    assert drafts[0]["entry_type"] == "til"
    assert drafts[0]["publish_status"] == "draft" and drafts[0]["visibility"] == "private"
    assert len(owner.get(OWNER + "/entries").json()) == 2
    stored = owner.get(OWNER + "/calendar").json()[0]
    assert stored["source_entry_id"] == source["id"] and stored["output_entry_id"] == drafts[0]["id"]
    timeline = owner.get(PUBLIC + "/timeline?year=2026&month=12")
    assert all(s not in timeline.text for s in ("SECRET", "2030", "due_date", "note", "source_entry_id"))
    assert timeline.json()["month_days"]["2026-12-18"][0]["title"] == "Shared"
    assert owner.get(PUBLIC + "/calendar").json() == [{"public_title": "Shared", "public_summary": "Done"}]
    patch(owner, path, visibility="private")
    assert owner.get(PUBLIC + "/calendar").json() == []
    assert owner.delete(OWNER + path).is_success


def jpeg():
    exif = Image.Exif()
    exif[274] = 6
    exif[272] = "Test Camera"
    exif[42033] = "SECRET SERIAL"
    rational = TiffImagePlugin.IFDRational
    exif[34853] = {1: "N", 2: (rational(30), rational(15), rational(1))}
    file = BytesIO()
    Image.new("RGB", (2048, 1024), "#1030c0").save(file, "JPEG", exif=exif)
    raw = file.getvalue()
    assert Image.open(BytesIO(raw)).getexif().get_ifd(34853)[1] == "N"
    return raw


def upload(http, visibility="public"):
    raw = jpeg()
    response = http.post(OWNER + "/media/upload", files={"file": ("gps.jpg", raw, "image/jpeg")},
                         data={"visibility": visibility, "usage_type": "photo"})
    assert response.is_success, response.text
    return response.json(), raw


def public_url(media, variant="thumb"):
    with database.SessionLocal() as db:
        return storage.url(getattr(db.get(MediaAsset, media["id"]), variant + "_key"))


def test_exif_orientation_privacy_and_original(owner):
    media, raw = upload(owner)
    assert (media["width"], media["height"]) == (1024, 2048)
    assert media["exif_public"]["camera"] == "Test Camera" and "SECRET" not in str(media)
    original = OWNER + f"/media/{media['id']}/original"
    assert owner.get(original).content == raw
    with database.SessionLocal() as db:
        asset = db.get(MediaAsset, media["id"])
        assert all("://" not in key for key in (asset.object_key, asset.display_key, asset.thumb_key))
        original_key = asset.object_key
    for variant, edge in (("display_url", 1920), ("thumb_url", 480)):
        response = owner.get(media[variant])
        assert response.status_code == 200 and response.headers["content-type"] == "image/webp"
        with Image.open(BytesIO(response.content)) as image:
            assert image.size == (edge // 2, edge)
            assert not image.getexif() and not ({"exif", "xmp", "icc_profile"} & image.info.keys())
    owner.cookies.clear()
    assert owner.get(original).status_code == 401
    assert owner.get("/media/public/" + original_key).status_code == 404
    assert owner.get(public_url(media)).status_code == 404


def test_photo_secondary_visibility_and_stale_urls(owner):
    media, _ = upload(owner)
    hidden, _ = upload(owner, "private")
    article(owner, "private-attachment", visibility="private", media_ids=[hidden["id"]])
    roll = post(owner, "/photo-rolls", slug="summer", title="Summer", visibility="public")
    roll_path = f"/photo-rolls/{roll['id']}"
    values = dict(roll_id=roll["id"], visibility="public", featured_in_film=True,
                  shot_at="2025-12-31T17:00:00Z", series_tag="river")
    post(owner, "/photos", media_id=hidden["id"], back_note="SECRET", **values)
    photo = post(owner, "/photos", media_id=media["id"], **values)
    patch(owner, roll_path, cover_photo_id=photo["id"])
    path = f"/photos/{photo['id']}"
    public = owner.get(PUBLIC + "/photos?roll_slug=summer&series=river&year=2026&color=blue").json()
    assert public["total"] == 1 and "original_url" not in public["items"][0]
    assert owner.get(PUBLIC + "/photo-rolls").json()[0]["cover_thumb_url"] == public_url(media)
    assert owner.get(public_url(hidden, "display")).status_code == 404
    patch(owner, path, visibility="private")
    view = owner.get(PUBLIC + "/photo-rolls").json()[0]
    assert view["cover_thumb_url"] is None and view["photo_count"] == 0
    assert owner.get(public_url(media)).status_code == 404
    patch(owner, path, visibility="public")
    patch(owner, roll_path, visibility="private")
    assert owner.get(PUBLIC + "/photos").json()["total"] == 0
    assert owner.get(PUBLIC + "/timeline?year=2026&month=1").json()["filmstrip"] == []
    assert owner.get(public_url(media, "display")).status_code == 404
    assert owner.delete(OWNER + roll_path).status_code == 409
    assert owner.delete(OWNER + path).is_success


def test_locked_and_private_covers(owner):
    cover, _ = upload(owner)
    hidden, _ = upload(owner, "private")
    article(owner, "closed", entry_type="letter", cover_media_id=cover["id"],
            unlock_at=(database.now() + timedelta(days=1)).isoformat())
    article(owner, "essay", cover_media_id=hidden["id"], featured_in_film=True)
    for slug, media in (("closed", cover), ("essay", hidden)):
        assert owner.get(PUBLIC + "/entries/" + slug).json()["cover_url"] is None
        assert owner.get(public_url(media, "display")).status_code == 404
    frames = owner.get(PUBLIC + "/timeline?year=2026&month=12").json()["filmstrip"]
    assert len(frames) == 1 and frames[0]["image_url"] is None


def test_five_sequential_camera_uploads(owner):
    buf = BytesIO()
    with Image.new("RGB", (6000, 4000), "#5489aa") as camera:
        camera.save(buf, "JPEG")
    ids = set()
    for _ in range(5):
        response = owner.post(OWNER + "/media/upload", files={"file": ("camera.jpg", buf.getvalue())})
        assert response.is_success
        media = response.json()
        assert media["visibility"] == "private" and media["width"] == 6000
        ids.add(media["id"])
    assert len(ids) == 5


def test_invalid_media_and_limits(owner, monkeypatch):
    url = OWNER + "/media/upload"
    assert owner.post(url, files={"file": ("a.jpg", b"invalid")}).status_code == 400
    monkeypatch.setattr(settings, "max_pixels", 100)
    assert owner.post(url, files={"file": ("a.jpg", jpeg())}).status_code == 413
    assert owner.post(url, files=[("file", ("1.jpg", b"1")), ("file", ("2.jpg", b"2"))]).status_code == 400
    assert owner.post(url, files={"file": ("large", b"x" * (25 * 1024 * 1024 + 1))}).status_code == 413


def test_resources(owner):
    item = post(owner, "/resources", name="Example", url="https://example.org/", category="dev")
    assert not owner.get(PUBLIC + "/resources").json()
    path = f"/resources/{item['id']}"
    patch(owner, path, visibility="public")
    assert owner.get(PUBLIC + "/resources?category=dev&status=using").json()[0]["id"] == item["id"]
    assert owner.get(PUBLIC + "/search?q=Example").json()["resources"]
    assert owner.delete(OWNER + path).is_success


def test_repeatable_seed_and_year_boundary(client):
    with database.SessionLocal() as db:
        demo(db, 5)
        count = db.scalar(select(func.count(Entry.id)))
        demo(db, 5)
        assert db.scalar(select(func.count(Entry.id))) == count
    assert client.get(PUBLIC + "/timeline?year=2025&month=1").json()["month_days"]["2025-01-01"]
    assert len(client.get(PUBLIC + "/timeline?year=2026&month=12").json()["month_days"]["2026-12-18"]) >= 3
    assert client.get(PUBLIC + "/search?q=Ros2Demo").json()["entries"]
    assert client.get(PUBLIC + "/search?q=白榆").json()["entries"] == []
    assert len(client.get(PUBLIC + "/shelf").json()) == 4
    assert len(client.get(PUBLIC + "/resources?pinned=true").json()) == 1


def test_owner_preview_publish_and_orphan(owner):
    media, _ = upload(owner, "private")
    photo = post(owner, "/photos", media_id=media["id"], title="private title", tags=["SECRET"])
    path = f"/photos/{photo['id']}"
    assert not photo["effective_public"] and owner.get(PUBLIC + path).status_code == 404
    with TestClient(app) as visitor:
        for variant in ("thumb", "display"):
            url = f"{OWNER}/media/{media['id']}/{variant}"
            assert photo[variant + "_url"] == media[variant + "_url"] == url
            assert owner.get(url).headers["content-type"] == "image/webp"
            assert visitor.get(url).status_code == 401
            assert visitor.get(public_url(media, variant)).status_code == 404
        visible = patch(owner, path, visibility="public")
        assert visible["effective_public"] and visible == owner.get(OWNER + "/photos").json()[0]
        for key in ("width", "height", "dominant_color", "thumb_url", "display_url"):
            assert visible[key] == media[key]
        assert visible["exif_public"]["camera"] == "Test Camera"
        detail = visitor.get(PUBLIC + path).json()
        assert detail == visitor.get(PUBLIC + "/photos").json()["items"][0]
        assert not {"media_id", "title", "tags", "visibility", "effective_public"} & detail.keys()
        assert detail["thumb_url"].startswith("/media/public/thumb/")
        assert visitor.get(detail["thumb_url"]).status_code == 200
        assert owner.delete(OWNER + path).is_success
        for url in (PUBLIC + path, detail["thumb_url"], detail["display_url"]):
            assert visitor.get(url).status_code == 404
        assert owner.get(media["thumb_url"]).is_success


def test_protected_media_and_public_entry_refs(owner):
    hidden, _ = upload(owner, "private")
    vault = owner.post(OWNER + "/media/upload", files={"file": ("pic.jpg", jpeg())},
                       data={"usage_type": "vault"}).json()
    article(owner, "private-cover", visibility="private", cover_media_id=hidden["id"])
    for media in (hidden, vault):
        photo = post(owner, "/photos", visibility="public", media_id=media["id"])
        assert not photo["effective_public"]
        post(owner, "/shelf", visibility="public", title="Test", category="book",
             occurred_at="2026-01-01", cover_media_id=media["id"])
        assert owner.get(public_url(media)).status_code == 404
    assert not any(item["cover_url"] for item in owner.get(PUBLIC + "/shelf").json())
    asset, _ = upload(owner)
    article(owner, "attachment", media_ids=[asset["id"]])
    assert owner.get(public_url(asset)).is_success


def test_public_meta_profile_resources_and_search(owner):
    uses = [{"category": "photo", "items": [{"name": "lens", "detail": "50mm", "note": "daily"}]}]
    assert owner.put(OWNER + "/profile", json={"uses": uses}).json()["uses"] == uses
    assert owner.get(PUBLIC + "/profile").json()["uses"] == uses
    meta = dict(tech_stack=["A"], language="zh", status="done", badge="new",
                repo="https://example.org", postcard_note="Hi", postcard_location="Here")
    article(owner, "match", extra_meta={**meta, "unknown": "SECRET"})
    assert owner.get(PUBLIC + "/entries/match").json()["extra_meta"] == meta
    article(owner, "match-bad", extra_meta={"repo": "javascript:alert(1)"})
    assert owner.get(PUBLIC + "/entries/match-bad").json()["extra_meta"] == {}
    post(owner, "/entries", title="match secret", entry_type="vault")
    hits = owner.get(OWNER + "/search?q=match").json()
    for key in ("entries", "vault"):
        assert {"id", "visibility", "publish_status", "edit_route"} <= hits[key][0].keys()
    assert "edit_route" not in owner.get(PUBLIC + "/search?q=match").text
    row = post(owner, "/resources", name="Example", url="HtTP://Example.org/UP", visibility="public")
    assert row["url"] == "http://Example.org/UP"
    row = patch(owner, f"/resources/{row['id']}", url="HTTPS://X.org", icon_key="star", is_pinned=True)
    assert row["url"] == "https://X.org"
    assert not owner.get(PUBLIC + "/resources?pinned=false").json()
    assert owner.get(PUBLIC + "/resources?pinned=true").json()[0]["icon_key"] == "star"


def test_shelf_crud_and_search(owner):
    media, _ = upload(owner, "private")
    data = dict(title="Hidden shelf", category="movie", occurred_at="2025-01-02", rating=4,
                status="doing", creator="Director", cover_media_id=media["id"])
    assert owner.post(OWNER + "/shelf", json={**data, "rating": 6}).status_code == 422
    row = post(owner, "/shelf", **data)
    path = f"/shelf/{row['id']}"
    assert owner.get(OWNER + "/shelf").json() == [row]
    assert owner.get(OWNER + "/search?q=Director").json()["shelf"]
    assert not owner.get(PUBLIC + "/search?q=Director").json()["shelf"]
    assert not owner.get(PUBLIC + "/shelf").json()
    patch(owner, path, visibility="public", occurred_at="2025-02-01")
    found = owner.get(PUBLIC + "/shelf?category=movie&status=doing").json()
    assert found == owner.get(PUBLIC + "/search?q=Director").json()["shelf"]
    assert not {"visibility", "cover_media_id", "updated_at"} & found[0].keys()
    assert not owner.get(PUBLIC + "/shelf?status=done").json()
    url = found[0]["cover_url"]
    assert url == public_url(media) and owner.get(url).is_success
    assert owner.delete(OWNER + path).is_success
    assert owner.get(url).status_code == 404


def test_calendar_recurrence_upcoming_and_promotion(owner, monkeypatch):
    from app.routers import public
    monkeypatch.setattr(public, "now", lambda: datetime(2027, 2, 26, 16, tzinfo=database.UTC))
    base = dict(title="SECRET", note="SECRET", plan_date="2024-02-29", kind="anniversary",
                color_key="rose", icon_key="cake", repeat_rule="yearly", is_pinned=True,
                visibility="public", public_countdown=True)
    post(owner, "/calendar", **base, public_title=" \t　", public_summary="SECRET")
    post(owner, "/calendar", **{**base, "visibility": "private"}, public_title="SECRET")
    item = post(owner, "/calendar", **base, public_title="Birthday", public_summary="Happy")
    path = f"/calendar/{item['id']}"
    assert item["is_pinned"] and item["repeat_rule"] == "yearly"
    for key in ("color_key", "icon_key", "kind", "repeat_rule"):
        assert owner.patch(OWNER + path, json={key: "bad"}).status_code == 422
    assert len(owner.get(PUBLIC + "/calendar").json()) == 1
    response = owner.get(PUBLIC + "/timeline?year=2028&month=2")
    assert "SECRET" not in response.text
    event = response.json()["month_days"]["2028-02-29"][0]
    assert event["kind"] == "anniversary" and event["icon_key"] == "cake" and event["color_key"] == "rose"
    upcoming = response.json()["upcoming"]
    assert len(upcoming) == 1 and upcoming[0]["days_left"] == 1 and upcoming[0]["date"] == "2027-02-28"
    draft = post(owner, path + "/promote-draft", entry_type="note")
    assert draft["entry_type"] == "note" and post(owner, path + "/promote-draft")["id"] == draft["id"]
    patch(owner, f"/entries/{draft['id']}", expected_version=1, title="Birthday article",
          visibility="public", publish_status="published", occurred_at="2027-02-27T17:00:00Z")
    assert owner.get(PUBLIC + "/timeline").json()["heatmap"] == [{"date": "2027-02-28", "count": 1}]
    for offset in (400, 8, 7, 6, 5, 4, 3, 2, 0, -1):
        day = datetime(2027, 2, 27).date() + timedelta(days=offset)
        post(owner, "/calendar", plan_date=day.isoformat(), kind="mood", title="SECRET", public_title="Sun",
             visibility="public", public_countdown=True)
    assert [u["days_left"] for u in owner.get(PUBLIC + "/timeline").json()["upcoming"]] == list(range(6))


def test_on_this_day(owner):
    media, _ = upload(owner)
    post(owner, "/photos", media_id=media["id"], visibility="public", shot_at="2024-12-31T16:00:00Z")
    article(owner, "past", occurred_at="2023-12-31T20:00:00Z")
    article(owner, "this-year", occurred_at="2026-01-01")
    article(owner, "private", occurred_at="2025-01-01", visibility="private")
    article(owner, "sealed", occurred_at="2025-01-01", entry_type="letter",
            unlock_at=(database.now() + timedelta(days=1)).isoformat())
    rows = owner.get(PUBLIC + "/timeline?on_day=2026-01-01").json()["on_this_day"]
    assert [(r["year"], r["kind"]) for r in rows] == [(2025, "photo"), (2024, "entry")]
    assert rows[0]["thumb_url"] == public_url(media) and rows[1]["title"] == "past"


def test_drop_text_and_single_use(owner):
    row = post(owner, "/drops/text", content_text="无提取码")
    assert row["pickup_code"] is None and row["expires_at"] is None
    item = post(owner, "/drops/text", content_text="仅一次", generate_code=True, burn_after_read=True, ttl_hours=1)
    code = item["pickup_code"]
    assert len(code) == 4 and set(code) <= set("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")
    assert owner.get(OWNER + "/drops").json() == [item, row]
    owner.cookies.clear()
    url = PUBLIC + "/drops/pickup/" + code
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: owner.get(url), range(2)))
    assert sorted(r.status_code for r in results) == [200, 404]
    data = next(r.json() for r in results if r.is_success)
    assert data["content_text"] == "仅一次" and not {"id", "pickup_code", "object_key"} & data.keys()


def drop_file(http, **options):
    response = http.post(OWNER + "/drops/file", files={"file": ("../../报告.txt", b"data", "text/html")},
                         data={"generate_code": True, **options})
    assert response.is_success, response.text
    item = response.json()
    with database.SessionLocal() as db:
        key = db.get(DropItem, item["id"]).object_key
    assert key.startswith("drops/") and len(key) == 38 and "报告" not in key
    assert http.get("/media/public/" + key).status_code == 404
    return item, storage.path(key)


def test_drop_file_download_burn_and_delete(owner):
    item, path = drop_file(owner, burn_after_read=True, ttl_hours=2, title="Report")
    assert item["file_name"] == "报告.txt" and item["mime_type"] == "text/plain"
    assert owner.get(item["download_url"]).content == b"data" and path.exists()
    assert owner.get(OWNER + "/drops").json()[0]["download_count"] == 1
    url = PUBLIC + "/drops/pickup/" + item["pickup_code"]
    with TestClient(app) as visitor:
        data = visitor.get(url).json()
        assert "object_key" not in data and data["download_url"] == url + "/file"
        response = visitor.get(data["download_url"], headers={"Range": "bytes=0-1"})
        assert response.content == b"data" and response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["content-disposition"].startswith("attachment;")
        assert visitor.get(url).status_code == visitor.get(url + "/file").status_code == 404
    assert not path.exists() and not owner.get(OWNER + "/drops").json()
    item, path = drop_file(owner)
    assert owner.delete(OWNER + f"/drops/{item['id']}").is_success and not path.exists()


def test_drop_file_limits(owner):
    url = OWNER + "/drops/file"
    assert owner.post(url, files={"file": ("bad.exe", b"X")}).status_code == 400
    assert owner.post(url, files=[("file", ("a.txt", b"X"))] * 2).status_code == 400
    assert owner.post(url, files={"file": ("a.txt", b"X")}, data={str(i): "x" for i in range(5)}).status_code == 400
    assert owner.post(url, files={"file": ("a.txt", b"x" * (25 * 1024 * 1024 + 1))}).status_code == 413


def test_drop_expiration(owner):
    text = post(owner, "/drops/text", content_text="Expired", generate_code=True)
    item, path = drop_file(owner)
    with database.SessionLocal() as db:
        for row in db.scalars(select(DropItem)):
            row.expires_at = database.now() - timedelta(seconds=1)
        db.commit()
    assert owner.get(PUBLIC + "/drops/pickup/" + text["pickup_code"]).status_code == 404
    assert owner.get(OWNER + "/drops").json() == [] and not path.exists()
    assert owner.get(PUBLIC + "/drops/pickup/" + item["pickup_code"] + "/file").status_code == 404


def test_pickup_throttle(client, monkeypatch):
    url = PUBLIC + "/drops/pickup/0000"
    start = drops.monotonic()
    for _ in range(9):
        assert client.get(url).status_code == 404
    assert client.get(url + "/file").status_code == client.get(url).status_code == 429
    monkeypatch.setattr(drops, "monotonic", lambda: start + 301)
    assert client.get(url).status_code == 404


def test_password_rotation_and_logout_all(owner):
    url = AUTH + "/change-password"
    data = {"old_password": PASSWORD, "new_password": "another-long-password"}
    with TestClient(app) as other:
        assert other.post(url, json=data).status_code == 401
        login(other)
        assert other.post(url, json=data).status_code == other.post(AUTH + "/logout-all").status_code == 403
        assert owner.post(url, json={**data, "new_password": "short"}).status_code == 422
        assert owner.post(url, json={**data, "old_password": "wrong"}).status_code == 401
        assert owner.post(url, json=data).json() == {"ok": True}
        assert owner.get(OWNER + "/photos").is_success and other.get(OWNER + "/photos").status_code == 401
        assert other.post(AUTH + "/login", json={"username": "kardy", "password": PASSWORD}).status_code == 401
        assert other.post(AUTH + "/login", json={"username": "kardy", "password": data["new_password"]}).is_success
        assert owner.post(AUTH + "/logout-all").json() == {"ok": True}
        assert "session" not in owner.cookies and "csrf_token" not in owner.cookies
        assert other.get(OWNER + "/photos").status_code == owner.get(OWNER + "/photos").status_code == 401


def test_export_private_data_without_auth_material(owner, hashed):
    article(owner, "archived", visibility="private", tags=["tag"])
    response = owner.get(OWNER + "/export")
    assert all(key not in response.text for key in ("password_hash", "sessions", "token_hash", hashed, "SECRET"))
    data = response.json()
    assert data["entries"][0]["slug"] == "archived" and data["entry_tags"]
    assert {"media_assets", "calendar_items", "resources", "shelf_items", "drop_items"} <= data.keys()


def test_seed_owner_only(tmp_path):
    path = tmp_path / "owner.db"
    env = dict(os.environ, DATABASE_URL="sqlite:///" + path.as_posix(), PYTHONDONTWRITEBYTECODE="1",
               OWNER_PASSWORD=PASSWORD, MEDIA_DIR=str(tmp_path / "media"))
    command = [sys.executable, "-m", "app.scripts.seed", "--owner-only"]
    subprocess.run(command, env=env, check=True)
    subprocess.run(command, env={**env, "OWNER_PASSWORD": "changed-test-password"}, check=True)
    with sqlite3.connect(path) as conn:
        assert security.hasher.verify(conn.execute("SELECT password_hash FROM users").fetchone()[0], PASSWORD)
        profile = json.loads(conn.execute("SELECT profile_json FROM users").fetchone()[0])
        assert profile["cover"] == DEFAULT_COVER
        for table in ("entries", "shelf_items", "resources", "calendar_items", "media_assets"):
            assert conn.execute(f"SELECT count(*) FROM {table}").fetchone() == (0,)
    conn.close()


@pytest.mark.parametrize("legacy", [False, True])
def test_alembic_upgrade(tmp_path, legacy):
    path = tmp_path / "upgrade.db"
    env = dict(os.environ, DATABASE_URL="sqlite:///" + path.as_posix(), PYTHONDONTWRITEBYTECODE="1")
    if legacy:
        # 重建 v1 的两个表，保留一条记录，模拟无 alembic_version 的旧库。
        with sqlite3.connect(path) as conn:
            conn.executescript("""
                CREATE TABLE calendar_items (
                    id INTEGER PRIMARY KEY, title VARCHAR NOT NULL, kind VARCHAR NOT NULL, plan_date DATE NOT NULL,
                    due_date DATE, is_done BOOLEAN NOT NULL, completed_at DATETIME, first_published_at DATETIME,
                    public_title VARCHAR NOT NULL, public_summary VARCHAR NOT NULL, source_entry_id INTEGER,
                    output_entry_id INTEGER UNIQUE, note VARCHAR NOT NULL, visibility VARCHAR NOT NULL
                );
                INSERT INTO calendar_items VALUES
                    (1,'plan','study','2024-12-01',NULL,0,NULL,NULL,'','',NULL,NULL,'private note','private');
                CREATE TABLE resources (
                    id INTEGER PRIMARY KEY, name VARCHAR NOT NULL, url_scheme VARCHAR NOT NULL,
                    url_target VARCHAR NOT NULL, category VARCHAR NOT NULL, my_take VARCHAR NOT NULL,
                    tips VARCHAR NOT NULL, status VARCHAR NOT NULL, created_at DATETIME NOT NULL,
                    first_published_at DATETIME, visibility VARCHAR NOT NULL
                );
                INSERT INTO resources VALUES
                    (1,'Docs','https','example.org','dev','','','using','2025-01-01',NULL,'private');
            """)
        conn.close()
    command = [sys.executable, "-m", "alembic"]
    subprocess.run(command + ["upgrade", "head"], env=env, check=True)
    if not legacy:
        subprocess.run(command + ["check"], env=env, check=True)
    with sqlite3.connect(path) as conn:
        tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert set(database.Base.metadata.tables) <= tables
        assert conn.execute("SELECT version_num FROM alembic_version").fetchone() == ("0001",)
        if legacy:
            assert conn.execute("SELECT note, repeat_rule, color_key, icon_key, is_pinned, public_countdown "
                                "FROM calendar_items").fetchone() == ("private note", "none", "", "", 0, 0)
            assert conn.execute("SELECT name, is_pinned, icon_key FROM resources").fetchone() == ("Docs", 0, "")
    conn.close()
