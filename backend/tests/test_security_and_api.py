"""每个测试用独立的 SQLite 文件与媒体目录，绝不清空开发库。"""
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image, TiffImagePlugin
from sqlalchemy import create_engine, event, func, select

from app.core import database, security
from app.core.config import settings
from app.main import app
from app.models import Entry, MediaAsset, Session, User
from app.scripts.seed import demo

PASSWORD = "A-test-only-password"
PUBLIC = "/api/public"
OWNER = "/api/owner"
AUTH = "/api/auth"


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
    owner.cookies.clear()
    assert owner.get(original).status_code == 401
    assert owner.get("/media/public/" + original_key).status_code == 404
    for variant, edge in (("display_url", 1920), ("thumb_url", 480)):
        response = owner.get(media[variant])
        assert response.status_code == 200 and response.headers["content-type"] == "image/webp"
        with Image.open(BytesIO(response.content)) as image:
            assert image.size == (edge // 2, edge)
            assert not image.getexif() and not ({"exif", "xmp", "icc_profile"} & image.info.keys())


def test_photo_secondary_visibility_and_stale_urls(owner):
    media, _ = upload(owner)
    hidden, _ = upload(owner, "private")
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
    assert owner.get(PUBLIC + "/photo-rolls").json()[0]["cover_thumb_url"] == media["thumb_url"]
    assert owner.get(hidden["display_url"]).status_code == 404
    patch(owner, path, visibility="private")
    view = owner.get(PUBLIC + "/photo-rolls").json()[0]
    assert view["cover_thumb_url"] is None and view["photo_count"] == 0
    assert owner.get(media["thumb_url"]).status_code == 404
    patch(owner, path, visibility="public")
    patch(owner, roll_path, visibility="private")
    assert owner.get(PUBLIC + "/photos").json()["total"] == 0
    assert owner.get(PUBLIC + "/timeline?year=2026&month=1").json()["filmstrip"] == []
    assert owner.get(media["display_url"]).status_code == 404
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
        assert owner.get(media["display_url"]).status_code == 404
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
