from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db, now
from app.core.security import (
    CSRF_COOKIE, SESSION_COOKIE, authenticate, csrf, current_session, hasher, login_lock, require_owner, start_session,
)
from app.models import Session as LoginSession, User

router = APIRouter(prefix="/api/auth", tags=["认证"])


class Login(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=512)


@router.post("/login")
def login(data: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    # 登录与改密串行至提交，防止旧密码校验通过后在吊销操作之后新建会话。
    with login_lock:
        user = authenticate(db, request.client.host if request.client else "-", data.username, data.password)
        old = current_session(request, db)
        if old:
            old.revoked_at = now()
        return {"username": user.username, "csrf_token": start_session(db, user, response)}


@router.get("/me")
def me(request: Request, db: Session = Depends(get_db)):
    session = current_session(request, db)
    if not session:
        return {"authenticated": False, "username": None, "csrf_token": None}
    return {"authenticated": True, "username": db.get(User, session.user_id).username,
            "csrf_token": csrf(request.cookies[SESSION_COOKIE])}


def clear_cookies(response):
    for name in (SESSION_COOKIE, CSRF_COOKIE):
        response.delete_cookie(name, path="/", secure=settings.cookie_secure,
                               httponly=name == SESSION_COOKIE, samesite="lax")
    return {"ok": True}


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    require_owner(request, db).revoked_at = now()
    db.commit()
    return clear_cookies(response)


def revoke_sessions(db, session, keep_current=False):
    stmt = update(LoginSession).where(LoginSession.user_id == session.user_id, LoginSession.revoked_at.is_(None))
    if keep_current:
        stmt = stmt.where(LoginSession.token_hash != session.token_hash)
    db.execute(stmt.values(revoked_at=now()))
    db.commit()


@router.post("/logout-all")
def logout_all(request: Request, response: Response, db: Session = Depends(get_db)):
    with login_lock:
        revoke_sessions(db, require_owner(request, db))
    return clear_cookies(response)


class ChangePassword(BaseModel):
    old_password: str = Field(min_length=1, max_length=512)
    new_password: str = Field(min_length=6, max_length=512)


@router.post("/change-password")
def change_password(data: ChangePassword, request: Request, db: Session = Depends(get_db)):
    with login_lock:
        session = require_owner(request, db)
        user = db.get(User, session.user_id)
        authenticate(db, request.client.host if request.client else "-", user.username, data.old_password)
        user.password_hash = hasher.hash(data.new_password)
        revoke_sessions(db, session, keep_current=True)
    return {"ok": True}
