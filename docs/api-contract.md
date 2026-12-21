# 前后端接口契约（API Contract v2）

> **状态**：v2 冻结契约（覆盖 P0 安全/联调修复 + 日历升级 + 云中转站 + 兴趣私藏架 + 公私快捷书签舱）  
> **前端**：`frontend/src/types/api.ts` 与本文件严格 1:1 对齐  
> **后端**：`backend/` 由 Codex (`gpt-6.3-astra` / `high`) 实现，支持 SQLite（本地开发）与 PostgreSQL（生产）无缝切换，并配齐 Alembic 迁移。

---

## 一、三层路由与安全红线

| 前缀 | 方法 | 权限与安全要求 |
| --- | --- | --- |
| `/api/public/*` | `GET` | 无需登录；**强制只返回公开、已发布、已解锁、未过期数据**；严格走公开白名单 Schema |
| `/api/auth/*` | `GET` / `POST` | Argon2 单站主鉴权、登录限流、可吊销服务端会话、改密码吊销其他会话、Cookie `HttpOnly; SameSite=Lax`（HTTPS 带 `Secure`）+ CSRF (`X-CSRF-Token`) |
| `/api/owner/*` | `GET/POST/PUT/PATCH/DELETE` | **全部接口强制鉴权（未登录 401）+ 写操作校验 CSRF** |

### 关键隐私硬规则（v2 强化）
1. **媒体孤立拒绝访问（P0-1 修复）**：`GET /media/public/{path}` 的 `may_serve()` 要求 `asset.visibility == "public"` **且至少存在一条合法公开引用**（公开可见 `Photo`、公开已发布且已解锁 `Entry` 封面/附件、或公开 `ShelfItem` 封面）。**无任何引用的孤立 `MediaAsset` 一律返回 `404`**，彻底杜绝删除照片或上传中断后旧链接复活。
2. **站主私密图鉴权预览 & 安全转公开（P0-2 修复）**：
   - 新增 `GET /api/owner/media/{id}/thumb`、`GET /api/owner/media/{id}/display`（站主鉴权读取，不限公私）；
   - `GET /api/owner/photos` 返回的 `thumb_url`/`display_url` 统一指向上述站主鉴权地址，并返回 `width`、`height`、`exif_public`、`dominant_color`、`effective_public`；
   - `POST/PATCH /api/owner/photos` 将 `visibility` 设为 `public` 时，若关联 `MediaAsset` 非 `vault` 且未被任何私密 `Entry` 引用，安全联动将 `MediaAsset.visibility` 设为 `public`。
3. **时光信封拦截**：`entry_type == "letter"` 且 `unlock_at > server_utc_now` 时，公开接口必返回 `is_locked: true`、`summary: ""`、`content_md: ""`、`tags: []`、`cover_url: null`，且不进搜索与胶片。
4. **储物间硬约束**：`entry_type == "vault"` 强制 `visibility = "private"`，尝试改公开返回 `400`。
5. **公开日历投影**：仅当 `visibility == "public"` 且 `public_title` 非空时才投影到公开日历与时间轴，绝不输出私人 `title`、`note` 或 `due_date`。
6. **云中转站提取码防爆破**：`GET /api/public/drops/pickup/{code}` 按 IP 限流（5 分钟内失败 10 次返回 `429`）；未过期的提取码仅暴露该条记录；过期记录懒清理并返回 `404`；上传文件存于私有 `drops/` 目录，绝不挂载到 `/media/public`。

---

## 二、统一错误与分页格式

```json
// 错误响应
{ "detail": "人类可读中文错误说明", "code": "UNAUTHORIZED | CONFLICT | VALIDATION_ERROR | NOT_FOUND | RATE_LIMITED" }

// 分页响应
{ "items": [], "total": 42, "page": 1, "page_size": 20 }
```

---

## 三、核心端点清单（v2 完整版）

### 1. 健康检查与认证 (`/api/public/health`, `/api/auth/*`)
- `GET /api/public/health` → `{ "status": "ok", "server_time": "..." }`
- `POST /api/auth/login` → `{ "username": string, "csrf_token": string }`
- `POST /api/auth/logout` → `{ "ok": true }`
- `POST /api/auth/logout-all`（鉴权 + CSRF）→ 吊销该站主全部会话并清 Cookie，`{ "ok": true }`
- `POST /api/auth/change-password`（鉴权 + CSRF）Body `{ "old_password": string, "new_password": string (6..512) }` → 校验旧密码、更新 Argon2 哈希、吊销除当前外的所有会话，`{ "ok": true }`
- `GET /api/auth/me` → `{ "authenticated": bool, "username": string | null, "csrf_token": string | null }`

### 2. 公开接口 (`/api/public/*`)
- `GET /api/public/home` → 首页聚合摘要
- `GET /api/public/profile` → `Profile`（其中 `uses[].items[]` 支持 `{ name, detail, note? }`，`cover` 返回 `{ enabled, show_ring, show_constellations }` 默认 `{ true, false, true }`）
- `GET /api/public/entries?station=&entry_type=&tag=&maturity=&page=1&page_size=20` → `Page<PublicEntrySummary>`
  - `extra_meta` 白名单允许：`tech_stack`, `status`, `language`, `badge`, `repo`（`http(s)://`）, `postcard_note`, `postcard_location`
- `GET /api/public/entries/{slug}` → `PublicEntryDetail`
- `GET /api/public/photo-rolls` → `PublicPhotoRoll[]`
- `GET /api/public/photos?roll_slug=&series=&year=&focal=&color=&page=1&page_size=24` → `Page<PublicPhoto>`
- `GET /api/public/photos/{id}` → 单张公开照片详情 `PublicPhoto`（用于 `/darkroom?photo=ID` 跨页直达）
- `GET /api/public/timeline?year=2026&month=12&on_day=2026-12-19` →
  ```json
  {
    "heatmap": [{ "date": "2026-12-18", "count": 2 }],
    "month_days": {
      "2026-12-18": [
        { "kind": "entry|photo|milestone|anniversary", "title": "...", "summary": "...", "route": "/...", "badge": "...", "color_key": "...", "icon_key": "..." }
      ]
    },
    "upcoming": [
      { "id": 1, "date": "2026-12-31", "title": "...", "summary": "...", "kind": "milestone|anniversary", "icon_key": "star", "color_key": "amber", "days_left": 12 }
    ],
    "on_this_day": [
      { "year": 2025, "date": "2025-12-19", "kind": "photo|entry", "title": "...", "summary": "...", "route": "/...", "thumb_url": null }
    ],
    "filmstrip": [...]
  }
  ```
- `GET /api/public/resources?category=&status=&pinned=` → `PublicResource[]`（含 `id, name, url, category, my_take, tips, status, is_pinned, icon_key`）
- `GET /api/public/shelf?category=&status=` → `PublicShelfItem[]`（多元兴趣私藏架：`id, title, category, creator, status, rating, comment, cover_url, accent_color, occurred_at`）
- `GET /api/public/drops/pickup/{code}` → 凭 4 位提取码读取未过期临时投递内容（若 `burn_after_read=true` 且为文本则读后即焚）；失败限流 429，无效/过期返回 404
- `GET /api/public/drops/pickup/{code}/file` → 凭提取码下载临时文件（若 `burn_after_read=true` 则响应完成后焚毁）
- `GET /api/public/search?q=` → 公开搜索（`entries`, `rolls`, `resources`, `shelf`）

### 3. 站主私有接口 (`/api/owner/*`，全量鉴权 + 写操作 CSRF)
- `PUT /api/owner/profile` → 更新名片、外链、`/now`、`/uses`（保留 `note`）与开屏封面配置 `cover`（严格布尔白名单）
- `GET/POST/PATCH/DELETE /api/owner/entries` → 完整内容与储物间 CRUD（`PATCH` 校验 `expected_version`，支持单独写入 `draft_content_md` 暂存而不下线线上版本）
- `POST /api/owner/media/upload` (`multipart/form-data`: `file`, `usage_type`, `visibility`) → 返回 `MediaAssetOut`（`thumb_url`/`display_url` 指向 `/api/owner/media/{id}/thumb|display`）
- `GET /api/owner/media/{id}/thumb` & `/display` & `/original` → 站主鉴权读取媒体
- `GET/POST/PATCH/DELETE /api/owner/photo-rolls` & `/api/owner/photos` → 胶卷（支持改名/改封面/改公开性）与照片完整 CRUD
- `GET/POST/PATCH/DELETE /api/owner/calendar` → 扩展支持 `kind`（新增 `anniversary`、`mood`）、`color_key`、`icon_key`、`repeat_rule`（`none|yearly`）、`is_pinned`、`public_countdown`
- `POST /api/owner/calendar/{id}/promote-draft` → 可选 Body `{ "entry_type": "til" | "note" }`（默认 `"til"`），幂等沉淀草稿
- `GET/POST/PATCH/DELETE /api/owner/resources` → 公私双层书签与共享资源 CRUD（支持 `is_pinned`、`icon_key`、`visibility`）
- `GET/POST/PATCH/DELETE /api/owner/shelf` → 多元兴趣私藏架 CRUD（`movie|anime|book|game|music|other`，支持 `cover_media_id` 或 `cover_url` 或留空走 `accent_color` 自动封面）
- `GET /api/owner/drops`、`POST /api/owner/drops/text`、`POST /api/owner/drops/file`、`GET /api/owner/drops/{id}/download`、`DELETE /api/owner/drops/{id}` → 跨设备云中转站 CRUD 与文件下载
- `GET /api/owner/search?q=` → 站主全库搜索（`entries` 与 `vault` 均附带 `id`、`visibility`、`publish_status`、`edit_route`，并包含 `rolls`, `resources`, `photos`, `calendar`, `shelf`）
- `GET /api/owner/export` → 导出站主全站结构化 JSON 备份（不含密码哈希与会话表）
