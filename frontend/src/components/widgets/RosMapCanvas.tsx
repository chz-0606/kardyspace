import { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, RefreshCw, Route } from 'lucide-react';

/**
 * 工作室 Ros2Demo 交互展板：Nav2 规范栅格地图查看器 + A* 寻路演示
 * ------------------------------------------------------------
 * 严格遵循 Nav2 map_server 坐标换算约定（nav2_map_server/src/map_io.cpp）：
 *   world_x = origin_x + col * resolution
 *   world_y = origin_y + (height - 1 - row) * resolution   // 图像 Y 轴与地图世界坐标系相反
 * 栅格状态编码：0 = 空闲（自由空间），1 = 障碍物，2 = 未知区域
 * 寻路规则：8 邻域 A*，严格禁止“对角穿墙”（斜向移动必须两侧正交格均可通行）
 */

const COLS = 64;
const ROWS = 40;
const RESOLUTION = 0.05; // 0.05 m / cell（与 Ros2Demo 第 7 章 room.yaml 一致）
const ORIGIN_X = -1.6;
const ORIGIN_Y = -1.0;

type CellState = 0 | 1 | 2;
interface Point {
  col: number;
  row: number;
}

/** 生成贴近 Gazebo 室内扫描特征的演示房间地图（含外墙、隔断门洞、障碍桌与未扫描灰角） */
function createDemoRoomGrid(): CellState[][] {
  const g: CellState[][] = Array.from({ length: ROWS }, () => Array<CellState>(COLS).fill(0));
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      if (r <= 1 || r >= ROWS - 2 || c <= 1 || c >= COLS - 2) g[r][c] = 1;
      // 角落未扫到的未知灰色区域
      if (r < 8 && c > COLS - 12) g[r][c] = 2;
      if (r > ROWS - 9 && c < 11) g[r][c] = 2;
    }
  }
  // 房间内部隔墙（留两处门洞）
  for (let r = 2; r < ROWS - 2; r += 1) {
    if ((r < 11 || r > 17) && (r < 27 || r > 32)) g[r][24] = 1;
  }
  for (let c = 24; c < COLS - 2; c += 1) {
    if (c < 40 || c > 47) g[21][c] = 1;
  }
  // 仿真障碍物（桌椅/立柱）
  for (let r = 8; r <= 14; r += 1) for (let c = 10; c <= 15; c += 1) g[r][c] = 1;
  for (let r = 27; r <= 33; r += 1) for (let c = 36; c <= 43; c += 1) g[r][c] = 1;
  for (let r = 9; r <= 13; r += 1) for (let c = 43; c <= 49; c += 1) g[r][c] = 1;
  return g;
}

function runAStar(
  grid: CellState[][],
  start: Point,
  goal: Point,
  allowUnknown: boolean,
): Point[] {
  const isWalkable = (c: number, r: number) => {
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
    const cell = grid[r][c];
    return cell === 0 || (allowUnknown && cell === 2);
  };
  if (!isWalkable(start.col, start.row) || !isWalkable(goal.col, goal.row)) return [];

  const key = (c: number, r: number) => `${c},${r}`;
  const open: Point[] = [start];
  const cameFrom = new Map<string, Point>();
  const gScore = new Map<string, number>([[key(start.col, start.row), 0]]);
  const fScore = new Map<string, number>([
    [key(start.col, start.row), Math.hypot(goal.col - start.col, goal.row - start.row)],
  ]);

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  ] as const;

  const closed = new Set<string>();

  while (open.length > 0) {
    open.sort((a, b) => (fScore.get(key(a.col, a.row)) ?? Infinity) - (fScore.get(key(b.col, b.row)) ?? Infinity));
    const current = open.shift()!;
    const curKey = key(current.col, current.row);
    if (current.col === goal.col && current.row === goal.row) {
      const path: Point[] = [current];
      let k = curKey;
      while (cameFrom.has(k)) {
        const prev = cameFrom.get(k)!;
        path.push(prev);
        k = key(prev.col, prev.row);
      }
      return path.reverse();
    }
    closed.add(curKey);

    for (const [dc, dr, cost] of dirs) {
      const nc = current.col + dc;
      const nr = current.row + dr;
      if (!isWalkable(nc, nr)) continue;
      // 严禁对角穿墙：斜向移动时两个相邻正交格必须同时可通行
      if (dc !== 0 && dr !== 0) {
        if (!isWalkable(current.col + dc, current.row) || !isWalkable(current.col, current.row + dr)) {
          continue;
        }
      }
      const nKey = key(nc, nr);
      if (closed.has(nKey)) continue;

      const tentative = (gScore.get(curKey) ?? Infinity) + cost;
      if (tentative < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, current);
        gScore.set(nKey, tentative);
        fScore.set(nKey, tentative + Math.hypot(goal.col - nc, goal.row - nr));
        if (!open.some((p) => p.col === nc && p.row === nr)) {
          open.push({ col: nc, row: nr });
        }
      }
    }
  }
  return [];
}

export function RosMapCanvas() {
  const grid = useMemo(() => createDemoRoomGrid(), []);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [start, setStart] = useState<Point>({ col: 7, row: 20 });
  const [goal, setGoal] = useState<Point>({ col: 54, row: 31 });
  const [pickMode, setPickMode] = useState<'goal' | 'start'>('goal');
  const [allowUnknown, setAllowUnknown] = useState(false);
  const [hover, setHover] = useState<{ col: number; row: number; cell: CellState } | null>(null);
  const [notice, setNotice] = useState<string>('');

  const path = useMemo(() => runAStar(grid, start, goal, allowUnknown), [grid, start, goal, allowUnknown]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cellPx = 10;
    canvas.width = COLS * cellPx;
    canvas.height = ROWS * cellPx;

    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const state = grid[r][c];
        ctx.fillStyle = state === 0 ? '#f8fafc' : state === 1 ? '#1e293b' : '#cbd5e1';
        ctx.fillRect(c * cellPx, r * cellPx, cellPx, cellPx);
      }
    }

    // 淡栅格线
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 0.5;
    for (let c = 0; c <= COLS; c += 4) {
      ctx.beginPath();
      ctx.moveTo(c * cellPx, 0);
      ctx.lineTo(c * cellPx, ROWS * cellPx);
      ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r += 4) {
      ctx.beginPath();
      ctx.moveTo(0, r * cellPx);
      ctx.lineTo(COLS * cellPx, r * cellPx);
      ctx.stroke();
    }

    // 绘制 A* 规划路径
    if (path.length > 1) {
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      path.forEach((pt, idx) => {
        const x = pt.col * cellPx + cellPx / 2;
        const y = pt.row * cellPx + cellPx / 2;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // 起点与终点标记
    const drawPin = (pt: Point, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pt.col * cellPx + cellPx / 2, pt.row * cellPx + cellPx / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    };
    drawPin(start, '#0f766e');
    drawPin(goal, '#d96b27');
  }, [grid, path, start, goal]);

  const toGridCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(((e.clientX - rect.left) / rect.width) * COLS);
    const row = Math.floor(((e.clientY - rect.top) / rect.height) * ROWS);
    return {
      col: Math.max(0, Math.min(COLS - 1, col)),
      row: Math.max(0, Math.min(ROWS - 1, row)),
    };
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toGridCoords(e);
    const cell = grid[pt.row][pt.col];
    if (cell === 1 || (cell === 2 && !allowUnknown)) {
      setNotice('该位置是障碍物或不可通行未知区域，请点击白色空闲地面。');
      return;
    }
    setNotice('');
    if (pickMode === 'start') {
      setStart(pt);
      setPickMode('goal');
    } else {
      setGoal(pt);
    }
  };

  const worldX = hover ? (ORIGIN_X + hover.col * RESOLUTION).toFixed(2) : '--';
  const worldY = hover ? (ORIGIN_Y + (ROWS - 1 - hover.row) * RESOLUTION).toFixed(2) : '--';
  const cellText = hover ? (hover.cell === 0 ? '自由空间' : hover.cell === 1 ? '障碍物' : '未知区域') : '移动鼠标查看';
  const pathMeters = path.length > 1 ? ((path.length - 1) * RESOLUTION).toFixed(2) : '不可达';

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-life-soft text-life inline-flex items-center justify-center">
            <Route className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-ink">Nav2 栅格地图查看器 &amp; A* 寻路试玩</h3>
            <p className="text-xs text-muted">
              点击白色地面设定{pickMode === 'goal' ? '目标点（橙）' : '起点（绿）'}，自动避障且禁止对角穿墙
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setPickMode((m) => (m === 'goal' ? 'start' : 'goal'))}
            className="min-h-[34px] px-3 py-1 rounded-lg border border-line bg-surface-solid hover:border-life text-ink font-medium cursor-pointer"
          >
            当前点选：{pickMode === 'goal' ? '终点 (橙)' : '起点 (绿)'}
          </button>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-line bg-surface-subtle text-muted cursor-pointer">
            <input
              type="checkbox"
              checked={allowUnknown}
              onChange={(e) => setAllowUnknown(e.target.checked)}
              className="accent-life"
            />
            允许穿越未知灰区
          </label>
          <button
            type="button"
            onClick={() => {
              setStart({ col: 7, row: 20 });
              setGoal({ col: 54, row: 31 });
              setNotice('');
            }}
            aria-label="重置起终点"
            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-line bg-surface-subtle hover:text-ink text-muted inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> 重置
          </button>
        </div>
      </div>

      <div className="rounded-xl overflow-hidden border border-line bg-slate-900/5">
        <canvas
          ref={canvasRef}
          onMouseMove={(e) => {
            const pt = toGridCoords(e);
            setHover({ ...pt, cell: grid[pt.row][pt.col] });
          }}
          onMouseLeave={() => setHover(null)}
          onClick={handleClick}
          className="w-full h-auto block cursor-crosshair"
        />
      </div>

      {notice && <p className="text-xs text-explore font-medium">{notice}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-muted pt-1 border-t border-dashed border-line">
        <span className="inline-flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-life" />
          World: ({worldX}m, {worldY}m) · {cellText}
        </span>
        <span>
          分辨率 {RESOLUTION}m/cell · 规划路径：<strong className="text-ink">{pathMeters === '不可达' ? '不可达' : `${pathMeters} m`}</strong>
        </span>
      </div>
    </div>
  );
}
