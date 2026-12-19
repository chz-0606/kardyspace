from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db, now
from app.core.security import (
    CSRF_COOKIE, SESSION_COOKIE, authenticate, csrf, current_session, require_owner, start_session,
)
from app.models import User

router = APIRouter(prefix="/api/auth", tags=["认证"])


class Login(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=512)


@router.post("/login")
def login(data: Login, request: Request, response: Response, db: Session = Depends(get_db)):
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


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    require_owner(request, db).revoked_at = now()
    db.commit()
    for name in (SESSION_COOKIE, CSRF_COOKIE):
        response.delete_cookie(name, path="/", secure=settings.cookie_secure,
                               httponly=name == SESSION_COOKIE, samesite="lax")
    return {"ok": True}
