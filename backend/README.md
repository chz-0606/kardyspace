# Kardy v2 后端

FastAPI、SQLAlchemy 2、Pydantic 2，支持 Python 3.10+。以下命令在 `backend` 目录执行。SQLite 随 Python 提供，无需另装数据库服务。首次安装 Python 依赖需要网络或本地 wheel 缓存。

## 本地启动

在 PowerShell 中执行以下命令。如已有 .env，请保留原配置。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.scripts.seed --owner-only
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

初次创建站主默认为 `kardy`，终端会隐藏输入并要求 6 至 512 个字符的密码。可通过 `OWNER_USERNAME` 修改初始用户名。无人值守初始化可临时设置 `OWNER_PASSWORD`，初始化后清除。不会创建通用默认密码，重复运行不会重置现有账号。

健康检查为 [health](http://127.0.0.1:8000/api/public/health)，交互接口文档在 [Swagger UI](http://127.0.0.1:8000/docs)。Vite 开发代理应同时转发 `/api` 和 `/media`。允许的跨域来源由 `CORS_ORIGINS` JSON 数组控制。

## 演示和验证

```powershell
.\.venv\Scripts\python.exe -m app.scripts.seed
.\.venv\Scripts\python.exe -m app.scripts.seed --til-count 300
.\.venv\Scripts\python.exe -m pytest -q
```

默认补齐 60 条无图 TIL 和演示记录。包含 2024 年末与 2025 年初的跨年记录、2026-12-18 同日多条、两封信、储物间、Ros2Demo、工具资源和三种画幅的本地生成样片。按 slug 或名称跳过已有样例。请仅在演示库执行完整种子脚本。测试使用 pytest 临时 SQLite 文件及媒体目录，包含 5 张 2400 万像素 JPEG 顺序上传，用时与机器性能有关。

## 接口约定

- 登录以 JSON 提交 `username`、`password`。浏览器携带 Cookie，写请求及退出时将登录或 `/api/auth/me` 返回的 `csrf_token` 放入 `X-CSRF-Token`。会话令牌只在数据库存摘要，可吊销。单进程对同一来源 5 分钟内连续失败 5 次后限流。反代仅应信任来自已知代理的来源地址。
- 站主列表返回数组，公开条目和照片返回分页对象。PATCH、DELETE 的路径在集合后加 `/{id}`。新条目默认私密草稿。暂存已发布文章时只写 `draft_content_md` 和 `expected_version`。正式替换正文时显式提交 `content_md`、`draft_content_md: null`、`publish_status: "published"` 和当前版本号。首次公开需同时设置 `visibility: "public"`。发生 409 后重新读取最新版本。
- 公开列表只给摘要，正文在详情加载。未到期信封的摘要、正文、标签和封面均隐藏。条目的媒体引用由 media_ids 记录。公开 extra_meta 允许 tech_stack、status、language、badge、postcard_note、postcard_location 的字符串或字符串数组，repo 仅接受小写 HTTP(S) 协议前缀的字符串。Markdown 渲染端仍需消毒 HTML 和链接协议。
- 无时区输入按 UTC+8 解释，数据库时间统一为 UTC。首页按首次公开时间计算 7 天内活跃，时间轴按实际发生日计算全年热力图、全年精选胶片和指定月份明细。日历公开事件只从 public_title 和 public_summary 取文案。转草稿会标记完成，保留来源并复用已有输出。
- 上传使用 multipart 字段 `file`，每次一张静态 JPEG、PNG 或 WebP，最大 25 MiB，默认 4000 万像素。可选 `usage_type` 和 `visibility`，默认 private。需公开展示的媒体上传时指定 public。原图可能包含 GPS，仅鉴权下载。缩略图和展示图最长边分别为 480 与 1920 像素，小图不放大。公开直链会复核媒体和引用状态。私密媒体的公开路径返回 404。
- 胶卷还有关联照片时，删除返回 409，请先移动或删除照片。这样可避免私密胶卷删除后其中的照片意外公开。
- 站主上传和照片接口使用鉴权预览地址。照片或私藏架转公开会联动公开非 vault 且未被私密文章引用的媒体。公开直链必须仍有可见照片、已解锁的已发布公开文章或公开私藏架引用。
- 日历公开标题必须包含非空白字符。年度事件从原日期起投影，平年闰日回落至 2 月 28 日。倒计时按东八区今天计算，on_day 只影响往年今日。转草稿默认 til，可传 note。
- 中转站默认不生成提取码，不设期限。文件限 25 MiB，存于私有 drops 目录。提取信息和下载接口共用每个 IP 的 5 分钟失败窗口，第 10 次失败返回 429。反代和应用访问日志应避免记录提取码。改密保留当前会话，全部退出会吊销所有会话。站主 JSON 导出含私密内容和未过期投递数据，不含密码哈希、会话或附件二进制，请妥善保存。

## 数据和容器

默认 `DATABASE_URL=sqlite:///./data/dev.db`，本地媒体目录为 `./data/media`。务必同时备份数据库和媒体。禁止把整个媒体目录映射为静态站点。媒体只存对象键，展示地址由存储适配器生成。名片和工具资源外链拆分存储。OSS 仅提供扩展接口，接入时应使用私有桶、内网上传和鉴权后的自定义域名短期签名。

PostgreSQL 示例为 `postgresql+psycopg://user:password@db:5432/kardy`，普通 postgresql:// 也会选用 psycopg 3。升级前备份数据库和媒体，再在 backend 目录执行 `python -m alembic upgrade head`。首版迁移支持空库和未登记 Alembic 版本的 v1 库。容器默认启动命令会先执行迁移。设置 `AUTO_CREATE_TABLES=false` 可关闭应用启动时的自动建表，自动建表不会给旧表加列。

```powershell
docker build -t kardy-backend .
docker run --rm -it --env-file .env -v kardy-data:/srv/data kardy-backend python -m app.scripts.seed --owner-only
docker run --rm --env-file .env -e COOKIE_SECURE=true -p 127.0.0.1:8000:8000 -v kardy-data:/srv/data kardy-backend
```

容器使用 Python 3.12 非特权用户，生产入口需 HTTPS 反向代理。保持一个进程、一个副本，使压图锁、登录和提取码限流在整个服务内生效。绑定宿主目录时确保 UID 10001 可读写数据卷。
