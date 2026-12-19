import { useState } from 'react';

interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

interface Euler {
  roll: number;
  pitch: number;
  yaw: number;
}

function roundTo(val: number, digits = 4): number {
  const factor = 10 ** digits;
  const rounded = Math.round(val * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * 欧拉角 (Roll, Pitch, Yaw, rad) -> 单位四元数 (x, y, z, w)
 * 约定：固定轴 XYZ / 内旋 ZYX (Yaw -> Pitch -> Roll)
 */
function eulerToQuat(rollRad: number, pitchRad: number, yawRad: number): Quat {
  const cr = Math.cos(rollRad * 0.5);
  const sr = Math.sin(rollRad * 0.5);
  const cp = Math.cos(pitchRad * 0.5);
  const sp = Math.sin(pitchRad * 0.5);
  const cy = Math.cos(yawRad * 0.5);
  const sy = Math.sin(yawRad * 0.5);

  return {
    w: cr * cp * cy + sr * sp * sy,
    x: sr * cp * cy - cr * sp * sy,
    y: cr * sp * cy + sr * cp * sy,
    z: cr * cp * sy - sr * sp * cy,
  };
}

/**
 * 四元数 (x, y, z, w) -> 欧拉角 (Roll, Pitch, Yaw, rad)
 * 自动归一化后再反算，兼容非单位四元数输入
 */
function quatToEuler(q: Quat): Euler {
  const norm = Math.hypot(q.x, q.y, q.z, q.w);
  if (norm < 1e-12) {
    return { roll: 0, pitch: 0, yaw: 0 };
  }
  const x = q.x / norm;
  const y = q.y / norm;
  const z = q.z / norm;
  const w = q.w / norm;

  const sinp = 2 * (w * y - z * x);
  if (Math.abs(sinp) >= 0.999999) {
    // 万向锁奇异点分支（Pitch = ±90°）：置 Roll = 0，用 2*atan2(z, w) 保证等价旋转无损还原
    const pitch = Math.sign(sinp) * (Math.PI / 2);
    const yaw = 2 * Math.atan2(z, w);
    return { roll: 0, pitch, yaw };
  }
  const pitch = Math.asin(sinp);

  const sinrCosp = 2 * (w * x + y * z);
  const cosrCosp = 1 - 2 * (x * x + y * y);
  const roll = Math.atan2(sinrCosp, cosrCosp);

  const sinyCosp = 2 * (w * z + x * y);
  const cosyCosp = 1 - 2 * (y * y + z * z);
  const yaw = Math.atan2(sinyCosp, cosyCosp);

  return { roll, pitch, yaw };
}

/**
 * 四元数 ↔ 欧拉角双向换算器
 * - 切换角度 (°) 与弧度 (rad) 时自动等值换算当前输入值
 * - 支持直接修改任意一侧（欧拉角或四元数），反向实时同步并检查单位模长
 */
export default function QuaternionTool() {
  const [unit, setUnit] = useState<'deg' | 'rad'>('deg');
  const [euler, setEuler] = useState<Euler>({ roll: 0, pitch: 0, yaw: 90 });
  const [quat, setQuat] = useState<Quat>(() => {
    const q = eulerToQuat(0, 0, Math.PI / 2);
    return {
      x: roundTo(q.x, 6),
      y: roundTo(q.y, 6),
      z: roundTo(q.z, 6),
      w: roundTo(q.w, 6),
    };
  });

  const toRad = (v: number, u: 'deg' | 'rad') => (u === 'deg' ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number, u: 'deg' | 'rad') => (u === 'deg' ? (v * 180) / Math.PI : v);

  const handleUnitSwitch = (nextUnit: 'deg' | 'rad') => {
    if (nextUnit === unit) return;
    const factor = nextUnit === 'rad' ? Math.PI / 180 : 180 / Math.PI;
    setEuler((prev) => ({
      roll: roundTo(prev.roll * factor, 4),
      pitch: roundTo(prev.pitch * factor, 4),
      yaw: roundTo(prev.yaw * factor, 4),
    }));
    setUnit(nextUnit);
  };

  const updateEulerAxis = (axis: keyof Euler, value: number) => {
    const safe = Number.isFinite(value) ? value : 0;
    const nextEuler = { ...euler, [axis]: safe };
    setEuler(nextEuler);
    const q = eulerToQuat(
      toRad(nextEuler.roll, unit),
      toRad(nextEuler.pitch, unit),
      toRad(nextEuler.yaw, unit),
    );
    setQuat({
      x: roundTo(q.x, 6),
      y: roundTo(q.y, 6),
      z: roundTo(q.z, 6),
      w: roundTo(q.w, 6),
    });
  };

  const updateQuatField = (field: keyof Quat, value: number) => {
    const safe = Number.isFinite(value) ? value : 0;
    const nextQuat = { ...quat, [field]: safe };
    setQuat(nextQuat);
    const rad = quatToEuler(nextQuat);
    setEuler({
      roll: roundTo(fromRad(rad.roll, unit), 4),
      pitch: roundTo(fromRad(rad.pitch, unit), 4),
      yaw: roundTo(fromRad(rad.yaw, unit), 4),
    });
  };

  const norm = Math.hypot(quat.x, quat.y, quat.z, quat.w);
  const isUnit = Math.abs(norm - 1) < 1e-3;

  const normalizeQuat = () => {
    if (norm < 1e-12) {
      setQuat({ x: 0, y: 0, z: 0, w: 1 });
      setEuler({ roll: 0, pitch: 0, yaw: 0 });
      return;
    }
    const normalized: Quat = {
      x: roundTo(quat.x / norm, 6),
      y: roundTo(quat.y / norm, 6),
      z: roundTo(quat.z / norm, 6),
      w: roundTo(quat.w / norm, 6),
    };
    setQuat(normalized);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-muted">
          旋转约定：<strong className="text-ink font-mono">内旋 ZYX (Roll-Pitch-Yaw)</strong> · 分量顺序{' '}
          <strong className="text-ink font-mono">(x, y, z, w)</strong>
        </span>
        <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-1">
          <button
            type="button"
            onClick={() => handleUnitSwitch('deg')}
            className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
              unit === 'deg' ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted'
            }`}
          >
            角度 (°)
          </button>
          <button
            type="button"
            onClick={() => handleUnitSwitch('rad')}
            className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
              unit === 'rad' ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted'
            }`}
          >
            弧度 (rad)
          </button>
        </div>
      </div>

      {/* 欧拉角侧 */}
      <div className="space-y-2">
        <div className="text-xs font-mono text-muted">欧拉角 Euler ({unit === 'deg' ? '角度 °' : '弧度 rad'}) — 修改任意轴即时同步四元数</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              { key: 'roll', label: 'Roll (X 轴滚转)' },
              { key: 'pitch', label: 'Pitch (Y 轴俯仰)' },
              { key: 'yaw', label: 'Yaw (Z 轴偏航)' },
            ] as const
          ).map((axis) => (
            <label key={axis.key} className="rounded-xl border border-line bg-surface-solid p-3.5 block space-y-2">
              <span className="text-xs text-muted block">{axis.label}</span>
              <input
                type="number"
                step={unit === 'deg' ? 5 : 0.1}
                value={euler[axis.key]}
                onChange={(e) => updateEulerAxis(axis.key, Number.parseFloat(e.target.value))}
                className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 font-mono text-sm text-ink outline-none focus:border-life"
              />
            </label>
          ))}
        </div>
      </div>

      {/* 四元数侧（双向可编辑） */}
      <div className="rounded-2xl border border-line bg-surface-solid p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-mono text-muted">
            四元数 Quaternion (x, y, z, w) — 直接编辑可反算欧拉角
          </span>
          <div className="flex items-center gap-2">
            <span className={`font-mono tabular-nums ${isUnit ? 'text-life' : 'text-explore'}`}>
              |q| = {norm.toFixed(6)}
            </span>
            {!isUnit && (
              <button
                type="button"
                onClick={normalizeQuat}
                className="px-2.5 py-1 rounded-lg bg-explore-soft text-explore font-semibold cursor-pointer"
              >
                一键归一化
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
          {(['x', 'y', 'z', 'w'] as const).map((k) => (
            <label key={k} className="rounded-xl bg-surface-subtle border border-line p-3 block space-y-1.5">
              <span className="text-xs text-muted uppercase block">{k}</span>
              <input
                type="number"
                step={0.05}
                value={quat[k]}
                onChange={(e) => updateQuatField(k, Number.parseFloat(e.target.value))}
                className="w-full rounded-lg border border-line bg-surface-solid px-2.5 py-1.5 text-sm font-bold text-life outline-none focus:border-life"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
