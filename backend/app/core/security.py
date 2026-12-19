import hashlib
import hmac
import secrets
from collections import OrderedDict, deque
from datetime import timedelta
from threading import RLock
from time import monotonic

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import HTTPException, Request, Response
from sqlalchemy import select

from app.core.config import settings
from app.core.database import now
from app.models import Session, User

hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=1)
# 单站主，限制 Argon2 同时消耗的内存。失败窗口按来源地址计数。
login_lock = RLock()
failures: OrderedDict[str, deque] = OrderedDict()
SESSION_COOKIE = "session"
CSRF_COOKIE = "csrf_token"


def authenticate(db, ip, username, password):
    with login_lock:
        t = monotonic()
        attempts = failures.pop(ip, deque())
        while attempts and attempts[0] <= t - 300:
            attempts.popleft()
        failures[ip] = attempts
        if len(failures) > 4096:
            failures.popitem(last=False)
        if len(attempts) >= 5:
            raise HTTPException(429, "登录失败次数过多，请稍后重试")
        user = db.get(User, 1, with_for_update=True)
        if user:
            try:
                if hasher.verify(user.password_hash, password) and user.username == username:
                    del failures[ip]
                    return user
            except (VerificationError, InvalidHashError):
                pass
        attempts.append(t)
        raise HTTPException(401, "账号或密码错误")


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def csrf(token):
    # 用高熵会话随机数派生，服务端不保存任何可直接重放的令牌。
    return hmac.new(token.encode(), b"csrf-v1", "sha256").hexdigest()


def start_session(db, user, response: Response):
    token = secrets.token_urlsafe(32)
    ttl = timedelta(hours=settings.session_hours)
    db.add(Session(token_hash=digest(token), user_id=user.id, expires_at=now() + ttl))
    db.commit()
    for name, value in ((SESSION_COOKIE, token), (CSRF_COOKIE, csrf(token))):
        response.set_cookie(name, value, max_age=int(ttl.total_seconds()), path="/",
                            httponly=name == SESSION_COOKIE, secure=settings.cookie_secure, samesite="lax")
    return csrf(token)


def current_session(request: Request, db):
    token = request.cookies.get(SESSION_COOKIE, "")
    if not token:
        return None
    return db.scalar(select(Session).where(
        Session.token_hash == digest(token), Session.revoked_at.is_(None), Session.expires_at > now()))


def require_owner(request: Request, db):
    session = current_session(request, db)
    if not session:
        raise HTTPException(401, "请先登录")
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        expected = csrf(request.cookies[SESSION_COOKIE]).encode()
        if not all(hmac.compare_digest(expected, value.encode()) for value in (
            request.cookies.get(CSRF_COOKIE, ""), request.headers.get("X-CSRF-Token", "")
        )):
            raise HTTPException(403, "CSRF 令牌缺失或无效")
    return session
