import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import { ArrowUpRight, Cpu, Route, Waves } from 'lucide-react';
import { SpotlightCard } from '@/components/common/SpotlightCard';

/**
 * 首页 Bento 互动实验室卡片（直接可玩，不占主视野但极有个人记忆点）
 * - Tab 1：单片机 PWM 占空比滑块 + 实时方波示波器 + 呼吸灯
 * - Tab 2：迷你 ROS 2 栅格地图点击即时 A* 寻路
 */

const COLS = 22;
const ROWS = 13;

function buildMiniGrid(): number[][] {
  const g = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      if (r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1) g[r][c] = 1;
    }
  }
  for (let r = 1; r < ROWS - 1; r += 1) {
    if (r !== 4 && r !== 5 && r !== 9) g[r][8] = 1;
  }
  for (let c = 12; c < 18; c += 1) g[6][c] = 1;
  g[3][4] = 1;
  g[4][4] = 1;
  g[9][15] = 1;
  g[10][15] = 1;
  return g;
}

function miniAStar(grid: number[][], start: [number, number], goal: [number, number]): [number, number][] {
  if (grid[goal[1]]?.[goal[0]] !== 0) return [];
  const key = (c: number, r: number) => `${c},${r}`;
  const open: [number, number][] = [start];
  const prev = new Map<string, [number, number]>();
  const gScore = new Map<string, number>([[key(start[0], start[1]), 0]]);
  const closed = new Set<string>();
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (open.length > 0) {
    open.sort(
      (a, b) =>
        (gScore.get(key(a[0], a[1])) ?? 999) +
        Math.abs(goal[0] - a[0]) +
        Math.abs(goal[1] - a[1]) -
        ((gScore.get(key(b[0], b[1])) ?? 999) + Math.abs(goal[0] - b[0]) + Math.abs(goal[1] - b[1])),
    );
    const cur = open.shift()!;
    const ck = key(cur[0], cur[1]);
    if (cur[0] === goal[0] && cur[1] === goal[1]) {
      const path: [number, number][] = [cur];
      let k = ck;
      while (prev.has(k)) {
        const p = prev.get(k)!;
        path.push(p);
        k = key(p[0], p[1]);
      }
      return path.reverse();
    }
    closed.add(ck);
    for (const [dc, dr] of dirs) {
      const nc = cur[0] + dc;
      const nr = cur[1] + dr;
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || grid[nr][nc] !== 0) continue;
      const nk = key(nc, nr);
      if (closed.has(nk)) continue;
      const score = (gScore.get(ck) ?? 999) + 1;
      if (score < (gScore.get(nk) ?? 999)) {
        prev.set(nk, cur);
        gScore.set(nk, score);
        if (!open.some((p) => p[0] === nc && p[1] === nr)) open.push([nc, nr]);
      }
    }
  }
  return [];
}

export function InteractiveLabCard() {
  const prefersReduced = useReducedMotion();
  const [tab, setTab] = useState<'pwm' | 'ros'>('pwm');

  // PWM 状态
  const [duty, setDuty] = useState(62);
  const [breathing, setBreathing] = useState(false);

  // 迷你 ROS 2 寻路状态
  const grid = useMemo(() => buildMiniGrid(), []);
  const [goal, setGoal] = useState<[number, number]>([18, 9]);
  const start: [number, number] = [2, 6];
  const path = useMemo(() => miniAStar(grid, start, goal), [grid, goal]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!breathing || prefersReduced || tab !== 'pwm') return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const s = (now - t0) / 1000;
      setDuty(Math.round(((Math.sin(s * 2.2 - Math.PI / 2) + 1) / 2) * 92 + 6));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [breathing, prefersReduced, tab]);

  useEffect(() => {
    if (tab !== 'ros') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = 16;
    canvas.width = COLS * size;
    canvas.height = ROWS * size;

    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        ctx.fillStyle = grid[r][c] === 1 ? '#1e293b' : '#f8fafc';
        ctx.fillRect(c * size, r * size, size, size);
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.strokeRect(c * size, r * size, size, size);
      }
    }

    if (path.length > 1) {
      ctx.strokeStyle = '#0d8a7a';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      path.forEach(([c, r], idx) => {
        const x = c * size + size / 2;
        const y = r * size + size / 2;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    const drawDot = (pt: [number, number], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(pt[0] * size + size / 2, pt[1] * size + size / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    };
    drawDot(start, '#0d8a7a');
    drawDot(goal, '#df6429');
  }, [tab, grid, path, goal]);

  // 3 周期 PWM 波形
  const periodW = 74;
  const highW = (duty / 100) * periodW;
  let wave = `M 4 ${duty > 0 ? 10 : 48}`;
  for (let i = 0; i < 3; i += 1) {
    const x0 = 4 + i * periodW;
    if (duty === 0) wave += ` L ${x0 + periodW} 48`;
    else if (duty === 100) wave += ` L ${x0 + periodW} 10`;
    else wave += ` L ${x0} 10 L ${x0 + highW} 10 L ${x0 + highW} 48 L ${x0 + periodW} 48`;
  }

  return (
    <SpotlightCard className="h-full p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-explore font-semibold">
            PLAYGROUND · 现场可玩实验
          </span>
          <h2 className="text-lg font-bold text-ink mt-0.5">软硬动手小玩具</h2>
          <p className="text-xs text-muted">不用跳转，直接拖滑块或点地图玩一玩</p>
        </div>

        <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('pwm')}
            className={`px-2.5 py-1 rounded-lg font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
              tab === 'pwm' ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 text-explore" /> PWM 灯
          </button>
          <button
            type="button"
            onClick={() => setTab('ros')}
            className={`px-2.5 py-1 rounded-lg font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
              tab === 'ros' ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            <Route className="w-3.5 h-3.5 text-life" /> ROS 寻路
          </button>
        </div>
      </div>

      {tab === 'pwm' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-12 gap-3 items-center">
            {/* LED 发光二极管 */}
            <div className="col-span-4 rounded-2xl bg-surface-subtle border border-line/70 p-3 flex flex-col items-center">
              <svg viewBox="0 0 90 90" className="w-16 h-16" role="img" aria-label={`LED 亮度 ${duty}%`}>
                <circle cx="45" cy="40" r="34" fill="var(--accent-lamp)" opacity={(duty / 100) * 0.48} />
                <path d="M39 60v22m12-22v16" stroke="var(--text-muted)" strokeWidth="3" strokeLinecap="round" />
                <path
                  d="M29 56V38a16 16 0 0 1 32 0v18h4v6H25v-6Z"
                  fill="var(--bg-surface-solid)"
                  stroke="var(--text-ink)"
                  strokeWidth="2"
                />
                <path
                  d="M31 55V38a14 14 0 1 1 28 0v17Z"
                  fill="var(--accent-lamp)"
                  opacity={0.1 + (duty / 100) * 0.9}
                />
              </svg>
              <span className="font-mono text-xs font-bold tabular-nums text-ink">{duty}%</span>
            </div>

            {/* 示波器波形 */}
            <div className="col-span-8 rounded-2xl bg-surface-subtle border border-line/70 p-3 space-y-1.5">
              <div className="flex justify-between font-mono text-[11px] text-muted tabular-nums">
                <span>PWM 1kHz</span>
                <span>{(duty * 0.033).toFixed(2)}V</span>
              </div>
              <svg viewBox="0 0 230 58" className="w-full h-14 overflow-visible">
                <line x1="0" y1="10" x2="230" y2="10" stroke="var(--border-line)" strokeDasharray="3 3" />
                <line x1="0" y1="48" x2="230" y2="48" stroke="var(--border-line)" strokeDasharray="3 3" />
                <path d={wave} fill="none" stroke="var(--accent-life)" strokeWidth="2.5" strokeLinejoin="round" />
              </svg>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              value={duty}
              onChange={(e) => {
                setBreathing(false);
                setDuty(Number(e.target.value));
              }}
              aria-label="PWM 占空比"
              className="flex-1 accent-life cursor-pointer"
            />
            <button
              type="button"
              onClick={() => setBreathing((v) => !v)}
              disabled={Boolean(prefersReduced)}
              className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                breathing
                  ? 'bg-life-soft border-life/40 text-life'
                  : 'bg-surface-solid border-line text-ink hover:border-life'
              }`}
            >
              <Waves className="w-3.5 h-3.5" /> {breathing ? '暂停' : '呼吸灯'}
            </button>
          </div>

          {/* 快捷档位 + 引脚遥测条（让 PWM 与暗房横卷视觉齐平且更具可玩性） */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5">
              {[
                { label: '微光 20%', val: 20 },
                { label: '标准 62%', val: 62 },
                { label: '满载 100%', val: 100 },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => {
                    setBreathing(false);
                    setDuty(preset.val);
                  }}
                  className={`px-2 py-1 rounded-lg border font-mono cursor-pointer transition-colors ${
                    duty === preset.val && !breathing
                      ? 'bg-life-soft border-life/40 text-life font-semibold'
                      : 'bg-surface-solid/80 border-line text-muted hover:text-ink'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <span className="font-mono text-muted tabular-nums">GPIO_18 · 3.3V</span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-2xl overflow-hidden border border-line bg-slate-900/5">
            <canvas
              ref={canvasRef}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const c = Math.max(1, Math.min(COLS - 2, Math.floor(((e.clientX - rect.left) / rect.width) * COLS)));
                const r = Math.max(1, Math.min(ROWS - 2, Math.floor(((e.clientY - rect.top) / rect.height) * ROWS)));
                if (grid[r][c] === 0) setGoal([c, r]);
              }}
              className="w-full h-auto block cursor-crosshair"
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono text-muted tabular-nums">
            <span>点击白色格子重设目标点</span>
            <span className="text-life font-semibold">步数：{path.length > 0 ? path.length - 1 : '不可达'}</span>
          </div>
        </div>
      )}

      <div className="pt-3 ticket-divider flex items-center justify-between text-xs">
        <span className="text-muted">单片机与 ROS 2 仅作克制小模块</span>
        <Link
          to={tab === 'pwm' ? '/start' : '/studio/ros2-gazebo-room-grid'}
          className="font-semibold text-life hover:underline inline-flex items-center gap-0.5"
        >
          完整展台 <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </SpotlightCard>
  );
}
