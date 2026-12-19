# 前后端接口契约（API Contract v1）

> **状态**：M1 冻结契约（前后端并行开发共同基准）  
> **前端**：`frontend/src/types/api.ts` 与本文件字段严格 1:1 对齐  
> **后端**：`backend/` 由 Codex (`gpt-6.3-astra` / `high`) 按本文件实现，默认 `FastAPI + SQLAlchemy 2 + Alembic`，支持 `DATABASE_URL` 在本地 SQLite（开发零安装）与生产 PostgreSQL 之间无缝切换。

---

## 一、三层路由与安全红线

| 前缀 | 方法 | 权限与安全要求 |
| --- | --- | --- |
| `/api/public/*` | 仅 `GET` | 无需登录；**强制只返回公开且已发布且已解锁数据**；所有响应走严格公开白名单 Schema（绝不输出 `password_hash`、`note` 私人备注、`draft_content_md`、私密关联对象） |
| `/api/auth/*` | `GET` / `POST` | 单站主登录（`argon2/bcrypt` 密码校验 + 登录失败频率限制）、退出并吊销服务端会话、查登录态；Cookie 必须带 `HttpOnly; SameSite=Lax`（HTTPS 生产带 `Secure`），并下发可读 CSRF Token Cookie（写请求校验 `X-CSRF-Token` 头） |
| `/api/owner/*` | `GET/POST/PUT/PATCH/DELETE` | **全部接口强制鉴权**（未登录统一返回 `401`）；写操作校验 CSRF；上传限制单文件大小、单批张数与最大像素 |

### 关键隐私硬规则
1. **时光信封拦截**：当 `entry_type == "letter"` 且 `unlock_at > server_utc_now` 时，`/api/public/entries` 和 `/api/public/entries/{slug}` **必须返回 `is_locked: true` 且 `summary: ""`、`content_md: ""`**，并禁止进入 `/api/public/search` 与精选胶片。
2. **关联二次校验**：公开查询照片时必须同时满足 `photo.visibility == "public"`、`media.visibility == "public"`，且所属 `roll`（若不为空）为 `public`；公开胶卷封面不得返回私密照片。
3. **储物间硬约束**：`entry_type == "vault"` 强制 `visibility = "private"`，接口尝试修改为 `public` 时返回 `400`。
4. **公开日历投影**：`calendar_items` 同步公开到 `/api/public/calendar` 时，**仅输出 `public_title` 与 `public_summary`**，绝不输出私有 `note`、`due_date` 或私有草稿标题。
5. **媒体三级尺寸与脱敏**：上传相机照片经单任务串行处理生成 `thumb`（WebP 缩略图）、`display`（WebP 屏幕展示图，自动按 EXIF Orientation 纠正方向、转 sRGB、**清除 GPS 和设备序列号**）、`original`（默认私有，仅站主鉴权读取）。数据库仅存稳定 `object_key`，由后端动态拼接/签发 URL。

---

## 二、统一错误与分页格式

```json
// 错误响应
{ "detail": "人类可读中文错误说明", "code": "UNAUTHORIZED | CONFLICT | VALIDATION_ERROR | NOT_FOUND | RATE_LIMITED" }

// 分页响应
{ "items": [], "total": 42, "page": 1, "page_size": 20 }
```

---

## 三、核心端点清单

### 1. 健康检查与认证 (`/api/public/health`, `/api/auth/*`)
- `GET /api/public/health` → `{ "status": "ok", "server_time": "2026-12-18T12:00:00Z" }`
- `POST /api/auth/login` Body `{ "username": string, "password": string }` → 设置会话 Cookie 与 CSRF Cookie，返回 `{ "username": string, "csrf_token": string }`
- `POST /api/auth/logout` → 吊销服务端会话并清除 Cookie，返回 `{ "ok": true }`
- `GET /api/auth/me` → 未登录返回 `{ "authenticated": false, "username": null }`；已登录返回 `{ "authenticated": true, "username": string, "csrf_token": string }`

### 2. 公开接口 (`/api/public/*`)
- `GET /api/public/home` → 首页聚合摘要：
  ```json
  {
    "now": { "headline": "...", "focus": ["..."], "updated_at": "2026-12-18" },
    "stations": [
      {
        "station_id": "start|river|darkroom|clock|library|tools|studio",
        "public_count": 12,
        "recently_active": true,
        "latest_published_at": "2026-12-18T08:00:00Z",
        "featured": {
          "kind": "entry|photo_roll",
          "slug": "...",
          "title": "...",
          "summary": "...",
          "occurred_at": "2026-12-18",
          "badge": "...",
          "cover_url": null
        }
      }
    ]
  }
  ```
- `GET /api/public/profile` → `{ "name": "Kardy", "tagline": "...", "bio": "...", "links": [...], "now": {...}, "uses": [...] }`（严禁含密码/邮箱私密配置以外的敏感字段）
- `GET /api/public/entries?station=&entry_type=&tag=&maturity=&page=1&page_size=20` → 分页列表（`PublicEntrySummary[]`）
- `GET /api/public/entries/{slug}` → 单条详情（含 `content_md`、关联标签、相关推荐；未解锁信封隐藏正文）
- `GET /api/public/photo-rolls` → 公开胶卷列表（含封面缩略图与公开照片计数）
- `GET /api/public/photos?roll_slug=&series=&year=&focal=&color=&page=1&page_size=24` → 公开摄影照片列表（返回 `thumb_url`, `display_url`, `width`, `height`, `exif_public`, `dominant_color`, `back_note`, `shot_at`, `roll_slug`, `series_tag`；**不含 `original_url`**）
- `GET /api/public/timeline?year=2026&month=12` → 返回 `{ "heatmap": [{ "date": "2026-12-18", "count": 2 }], "month_days": { "2026-12-18": [{ "kind": "entry|photo|milestone", "title": "...", "summary": "...", "route": "/..." }] }, "filmstrip": [...] }`
- `GET /api/public/resources?category=&status=` → 公开精选资源列表（`id`, `name`, `url`, `category`, `my_take`, `tips`, `status`）
- `GET /api/public/search?q=` → 跨公开文章、TIL、胶卷、项目、资源分组搜索结果（未解锁信封不命中）

### 3. 站主私有接口 (`/api/owner/*`，全量强制鉴权 + 写操作 CSRF)
- `PUT /api/owner/profile` → 更新 `/now`、`/uses`、名片信息
- `GET /api/owner/entries?station=&publish_status=&visibility=&entry_type=` → 查看全部（含草稿、私密、储物间）
- `POST /api/owner/entries` → 新建条目（`entry_type == 'vault'` 强制 `visibility='private'`）
- `PATCH /api/owner/entries/{id}` → 更新/防抖暂存 `draft_content_md`/发布/撤回；**校验 `expected_version` 乐观锁，版本冲突返回 `409 CONFLICT`**
- `DELETE /api/owner/entries/{id}` → 删除条目
- `POST /api/owner/media/upload` (`multipart/form-data`) → 上传图片（单文件 ≤ 25MB，串行压缩生成 `thumb`/`display` + 脱敏 EXIF + 计算主色系），返回 `MediaAssetOut`
- `GET /api/owner/media/{id}/original` → 仅站主可获取私有原图文件或短期签名地址
- `GET/POST/PATCH/DELETE /api/owner/photo-rolls` & `/api/owner/photos` → 胶卷与照片管理（支持编辑 `back_note`, `series_tag`, `featured_in_film`, `visibility`, `sort_order`）
- `GET/POST/PATCH/DELETE /api/owner/calendar` → 个人日历与学习计划 CRUD（支持 `plan_date`, `due_date`, `is_done`, `visibility`, `public_title`, `public_summary`, `source_entry_id`, `output_entry_id`, `note`）
- `POST /api/owner/calendar/{id}/promote-draft` → 完成计划一键沉淀为图书馆草稿（若已有 `output_entry_id` 则幂等返回该草稿，不重复创建）
- `GET/POST/PATCH/DELETE /api/owner/resources` → 共享/私人资源 CRUD
- `GET /api/owner/search?q=` → 站主全库搜索（包含私密储物间、草稿、未解锁信封）
