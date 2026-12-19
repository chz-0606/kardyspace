# kardyspace

> A luminous, interactive personal digital space — blending daily calendar, gallery, notes, collections, micro-tools, and a private owner workbench. Built with **React 19** & **FastAPI**.

## ✨ Highlights

- **Morning-Light Soft Mesh Gradient × Interactive Bento UI**：多层晨光浅色流光渐变 + 磨砂玻璃卡片 + 一键切换深色暗房模式，完整支持 `prefers-reduced-motion` 与响应式布局。
- **Public Space（公开空间）**：
  - 交互式 Bento 首页（3D 相机相片叠放堆、手风琴展开光影横卷、技术笔记与 TIL 筛选、纯前端微工具直达、时间脉搏、翻转名片与明信片/封蜡时光信封）；
  - 暗房摄影展墙（保原比例不裁切 + 胶卷印样 + 暗色灯箱看 EXIF 参数与背面手记）；
  - 学习笔记 & TIL 便签流（自动大纲目录 + DOMPurify 安全渲染）；
  - 6 个独立懒加载零后端纯前端微工具 + 主观评语共享资源库；
  - 公开时间轴（更新热力图 + 月历聚合 + 精选时间胶片）与全局 `Ctrl+K` 搜索。
- **Owner Workbench（站主运维书桌 `/desk/*`）**：
  - 全量可视化增删改（内容与私密储物间、摄影胶卷与传图、学习日历与公开投影、共享资源、个人名片与 `/now` `/uses`）；
  - 前端支持 `VITE_API_MODE=mock`（本地持久化演示）与 `VITE_API_MODE=api`（直连 FastAPI 后端）一键切换。
- **Security-First FastAPI Backend**：
  - Argon2 单站主鉴权 + 登录限流 + 可吊销服务端会话 + CSRF；
  - 时光信封后端硬拦截、私人储物间硬锁私有、文章编辑乐观锁 `409`、日历转草稿幂等；
  - Pillow 串行三级媒体管线（自动纠正 EXIF 旋转、彻底剥离 GPS 与序列号生成 WebP 缩略图/展示图、原图私有归档）。

---

## 📁 Project Structure

```text
kardyspace/
├── frontend/                   # React 19 + TypeScript + Vite + Tailwind CSS v4 + Motion
├── backend/                    # FastAPI + SQLAlchemy 2 + Pydantic 2 + Pillow + pytest
├── docs/
│   ├── api-contract.md         # 前后端三层接口契约与隐私红线
│   └── 待优化问题清单.md         # 下一阶段迭代与联调待办清单
├── 网站设计与分模块施工方案.md    # 项目整体设计与分模块规划
└── 施工日志.md                  # 前后端施工与验收日志
```

---

## 🚀 Quick Start

### 1. Frontend（默认本地演示模式，零后端依赖）

```bash
cd frontend
npm install
npm run dev
```

打开 `http://localhost:5173` 即可预览完整界面与交互（登录任意非空账号密码体验 `/desk` 运维后台）。如需连接本地真实后端，将 `frontend/.env.example` 复制为 `.env` 并将 `VITE_API_MODE=api`。

### 2. Backend（FastAPI + 本地 SQLite）

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS / Linux:      source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python -m app.scripts.seed --owner-only
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

运行后端安全与接口测试：

```bash
pytest -q
```

---

## 📖 More Docs

- 前端详细说明与构建部署：[frontend/README.md](./frontend/README.md)
- 后端详细说明与 Docker 运行：[backend/README.md](./backend/README.md)
- 接口契约与安全边界：[docs/api-contract.md](./docs/api-contract.md)
- 后续迭代与待优化清单：[docs/待优化问题清单.md](./docs/待优化问题清单.md)
