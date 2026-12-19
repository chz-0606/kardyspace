from abc import ABC, abstractmethod
from pathlib import Path
from urllib.parse import quote

from fastapi import HTTPException
from starlette.responses import FileResponse, Response

from app.core.config import settings


class StorageBackend(ABC):
    provider: str

    @abstractmethod
    def put(self, key: str, data: bytes) -> None: ...

    @abstractmethod
    def delete(self, key: str) -> None: ...

    @abstractmethod
    def serve(self, key: str, mime: str, download: bool = False) -> Response: ...

    def url(self, key: str) -> str:
        if not key.startswith(("thumb/", "display/")):
            raise ValueError("原图不能生成公开地址")
        return "/media/public/" + quote(key)


class LocalStorage(StorageBackend):
    provider = "local"

    def path(self, key):
        root = settings.media_dir.resolve()
        path = (root / key).resolve()
        if not path.is_relative_to(root):
            raise HTTPException(404, "文件不存在")
        return path

    def put(self, key, data):
        path = self.path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as target:
            target.write(data)

    def delete(self, key):
        self.path(key).unlink(missing_ok=True)

    def serve(self, key, mime, download=False):
        path = self.path(key)
        if not path.is_file():
            raise HTTPException(404, "文件不存在")
        return FileResponse(path, media_type=mime, filename=path.name if download else None,
                            headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


class OssStorage(StorageBackend):
    """预留私有桶。写入走同地域内网，展示经鉴权网关签发自定义域名短链。"""
    provider = "oss"

    def put(self, key, data):
        raise NotImplementedError("接入 OSS 内网 endpoint")

    def delete(self, key):
        raise NotImplementedError("接入 OSS 内网删除")

    def serve(self, key, mime, download=False):
        raise NotImplementedError("仅在路由校验后签发临时 URL，原图强制下载")


storage: StorageBackend = LocalStorage()
