import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Cpu, Waves } from 'lucide-react';

/**
 * 始发站硬件记忆彩蛋：单片机 LED 亮度 + 实时 PWM 方波示波器
 * - 拖动占空比（0% ~ 100%）实时联动左侧发光二极管亮度与右侧 PWM 周期方波
 * - 开启呼吸灯模式自动平滑渐变（若系统开启减弱动画则自动保持静态可调）
 */
export function PwmLedWidget() {
  const prefersReduced = useReducedMotion();
  const [duty, setDuty] = useState(55);
  const [breathing, setBreathing] = useState(false);

  useEffect(() => {
    if (!breathing || prefersReduced) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const t = (now - start) / 1000;
      const next = Math.round(((Math.sin(t * 2.1 - Math.PI / 2) + 1) / 2) * 95 + 5);
      setDuty(next);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [breathing, prefersReduced]);

  // 绘制 3 个 PWM 周期的示波器方波路径（宽 240，高 64）
  const periodW = 76;
  const highY = 12;
  const lowY = 52;
  const highW = Math.max(0, Math.min(periodW, (duty / 100) * periodW));
  let wavePath = `M 6 ${duty > 0 ? highY : lowY}`;
  for (let i = 0; i < 3; i += 1) {
    const x0 = 6 + i * periodW;
    const xHighEnd = x0 + highW;
    const xEnd = x0 + periodW;
    if (duty === 0) {
      wavePath += ` L ${xEnd} ${lowY}`;
    } else if (duty === 100) {
      wavePath += ` L ${xEnd} ${highY}`;
    } else {
      wavePath += ` L ${x0} ${highY} L ${xHighEnd} ${highY} L ${xHighEnd} ${lowY} L ${xEnd} ${lowY}`;
    }
  }

  return (
    <div className="glass-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-explore-soft text-explore inline-flex items-center justify-center">
            <Cpu className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-ink">名片夹层 · 单片机 PWM 小灯</h3>
            <p className="text-xs text-muted">以前调开发板呼吸灯留下的小记忆</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setBreathing((v) => !v)}
          disabled={Boolean(prefersReduced)}
          aria-pressed={breathing}
          className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
            breathing
              ? 'bg-life-soft border-life/40 text-life'
              : 'bg-surface-subtle border-line text-muted hover:text-ink'
          }`}
        >
          <Waves className="w-3.5 h-3.5" />
          {prefersReduced ? '已遵循减弱动画' : breathing ? '停止呼吸灯' : '启动呼吸灯'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        {/* 左侧：发光二极管 SVG */}
        <div className="sm:col-span-4 flex flex-col items-center justify-center p-3 rounded-xl bg-surface-subtle/80 border border-line/70">
          <svg viewBox="0 0 100 100" className="w-20 h-20" role="img" aria-label={`LED 亮度 ${duty}%`}>
            <circle
              cx="50"
              cy="44"
              r="36"
              fill="var(--accent-lamp)"
              opacity={(duty / 100) * 0.42}
            />
            <path d="M43 66v24m14-24v18" stroke="var(--text-muted)" strokeWidth="3.5" strokeLinecap="round" />
            <path
              d="M32 62V42a18 18 0 0 1 36 0v20h5v7H27v-7Z"
              fill="var(--bg-surface-solid)"
              stroke="var(--text-ink)"
              strokeWidth="2.2"
            />
            <path
              d="M34 61V42a16 16 0 1 1 32 0v19Z"
              fill="var(--accent-lamp)"
              opacity={0.08 + (duty / 100) * 0.92}
            />
            <path
              d="M40 44q0-8 7-12"
              stroke="#ffffff"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
              opacity="0.7"
            />
          </svg>
          <span className="font-mono text-xs tabular-nums text-ink font-semibold mt-1">
            Duty {duty}% · {(duty * 0.033).toFixed(2)}V
          </span>
        </div>

        {/* 右侧：实时 PWM 示波器波形与滑块 */}
        <div className="sm:col-span-8 space-y-3">
          <div className="rounded-xl bg-surface-subtle/80 border border-line/70 p-3">
            <div className="flex items-center justify-between text-[11px] font-mono text-muted mb-1.5">
              <span>PWM OUT · 1 kHz</span>
              <span className="tabular-nums">HIGH {(duty / 100).toFixed(2)} ms</span>
            </div>
            <svg viewBox="0 0 240 64" className="w-full h-14 overflow-visible" role="img" aria-label="PWM 实时方波图">
              <line x1="0" y1="12" x2="240" y2="12" stroke="var(--border-line)" strokeDasharray="3 3" />
              <line x1="0" y1="52" x2="240" y2="52" stroke="var(--border-line)" strokeDasharray="3 3" />
              <path
                d={wavePath}
                fill="none"
                stroke="var(--accent-life)"
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-muted">
              <span>手动调节 PWM 占空比</span>
              <span className="font-mono tabular-nums text-ink">{duty}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={duty}
              onChange={(e) => {
                setBreathing(false);
                setDuty(Number(e.target.value));
              }}
              aria-label="调节 PWM 占空比"
              className="w-full accent-life cursor-pointer"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
