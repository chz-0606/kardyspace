# kardyspace Frontend（React 19 + TypeScript + Vite + Tailwind CSS v4）

## 视觉与功能特点
- **晨光浅色流光渐变 × 磨砂玻璃 Bento 空间**（支持一键切换深色暗房，摄影灯箱自带沉浸暗底）；
- **清晰单行导航与全局 `Ctrl+K` 搜索**（`cmdk`）：首页 / 摄影 / 笔记 / 随笔 / 项目 / 工具 / 时间轴 / 关于；
- **交互式首页 Bento**：3D 相机相片叠放堆、手风琴展开光影横卷、可筛选笔记与 TIL、纯前端微工具快捷架、时间脉搏与可翻转名片/明信片；
- **暗房摄影（`/darkroom`）**：保原比例零裁切展墙 + 胶卷印样 + 暗色灯箱（EXIF 参数铭牌 + 翻看背面手记）；
- **学习笔记 & 日常随笔（`/library`、`/river`）**：长笔记自动目录、无图 TIL 票根流、翻转明信片与后端硬拦截时光信封；
- **工具与资源（`/tools`）**：6 个按需懒加载零后端纯前端微工具 + 主观评语共享资源库；
- **全量运维书桌（`/desk/*`）**：内容与私人储物间、摄影胶卷与传图、日历与学习计划、共享资源、个人名片与 `/now` `/uses` 可视化增删改。

## 本地启动
```bash
cd frontend
npm install
npm run dev
```
> Windows PowerShell 如遇脚本执行策略拦截 `npm.ps1`，改用 `npm.cmd install` 与 `npm.cmd run dev` 即可。

打开浏览器访问 `http://localhost:5173`。

## 切换真实后端
1. 复制 `.env.example` 为 `.env`；
2. 将 `VITE_API_MODE=mock` 改为 `VITE_API_MODE=api`；
3. 按 `../backend/README.md` 启动 FastAPI 后端（默认 `127.0.0.1:8000`），Vite 开发代理会自动转发 `/api/*` 与 `/media/*`。

## 生产构建与 Caddy 托管（2C2G 省内存方案）
```bash
npm run build
```
将生成的 `dist/` 目录挂载到云服务器 Caddy 的 `/srv/frontend`，同时分别反向代理 `/api/*` 与 `/media/*` 到 FastAPI 后端（切勿直接将本地媒体目录作为公开静态站点暴露，避免绕过私密权限校验），**无需在云服务器常驻 Node.js 进程**。

## 后期维护快捷入口
- 增删改文章、照片、日历、资源与个人资料：登录右上角「管理」进入 `/desk/*`；
- 调整站名、导航开关、首页模块显隐与备案号：`src/config/site.ts`；
- 调整浅色/深色主题与流光渐变色调：`src/styles/tokens.css`。
