from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException

from app.core.config import settings
from app.core.database import create_tables
from app.routers import auth, owner, public


@asynccontextmanager
async def lifespan(app):
    if settings.auto_create_tables:
        create_tables()
    yield


app = FastAPI(title="Kardy API", version="1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
)


@app.middleware("http")
async def private_cache(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(HTTPException)
async def http_error(request, exc):
    code = {401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT",
            429: "RATE_LIMITED"}.get(exc.status_code, "VALIDATION_ERROR")
    detail = exc.detail
    if not isinstance(detail, str) or detail.isascii():
        detail = {404: "地址不存在", 405: "请求方法不允许"}.get(exc.status_code, "请求格式不正确")
    return JSONResponse({"detail": detail, "code": code}, exc.status_code, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def invalid_request(request, exc):
    # 不回显输入，避免密码、文件及私人内容进入错误响应。
    return JSONResponse({"detail": "请求字段缺失或格式不正确", "code": "VALIDATION_ERROR"}, 422)


@app.exception_handler(IntegrityError)
async def conflict(request, exc):
    return JSONResponse({"detail": "记录重复、关联无效或仍被引用", "code": "CONFLICT"}, 409)


app.include_router(auth.router)
app.include_router(public.router)
app.include_router(public.media_router)
app.include_router(owner.router)
