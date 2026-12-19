import { useState } from 'react';

/**
 * ROS 2 TF 常用：欧拉角 (Roll, Pitch, Yaw) ↔ 四元数 (x, y, z, w) 换算
 * 约定：ROS 标准固定轴 XYZ / 内旋 ZYX（Yaw -> Pitch -> Roll），四元数分量顺序 (x, y, z, w)
 */
function eulerToQuat(rollRad: number, pitchRad: number, yawRad: number) {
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

export default function QuaternionTool() {
  const [unit, setUnit] = useState<'deg' | 'rad'>('deg');
  const [roll, setRoll] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [yaw, setYaw] = useState(90);

  const toRad = (v: number) => (unit === 'deg' ? (v * Math.PI) / 180 : v);
  const q = eulerToQuat(toRad(roll), toRad(pitch), toRad(yaw));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-muted">
          旋转约定：<strong className="text-ink font-mono">ROS 2 ZYX (Roll-Pitch-Yaw)</strong> · 分量顺序{' '}
          <strong className="text-ink font-mono">(x, y, z, w)</strong>
        </span>
        <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-1">
          <button
            type="button"
            onClick={() => setUnit('deg')}
            className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
              unit === 'deg' ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted'
            }`}
          >
            角度 (°)
          </button>
          <button
            type="button"
            onClick={() => setUnit('rad')}
            className={`px-3 py-1 rounded-lg font-medium cursor-pointer ${
              unit === 'rad' ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted'
            }`}
          >
            弧度 (rad)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'Roll (X 轴滚转)', value: roll, setter: setRoll },
          { label: 'Pitch (Y 轴俯仰)', value: pitch, setter: setPitch },
          { label: 'Yaw (Z 轴偏航)', value: yaw, setter: setYaw },
        ].map((axis) => (
          <label key={axis.label} className="rounded-xl border border-line bg-surface-solid p-3.5 block space-y-2">
            <span className="text-xs text-muted block">{axis.label}</span>
            <input
              type="number"
              step={unit === 'deg' ? 5 : 0.1}
              value={axis.value}
              onChange={(e) => axis.setter(Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-line bg-surface-subtle px-3 py-2 font-mono text-sm text-ink outline-none focus:border-life"
            />
          </label>
        ))}
      </div>

      <div className="rounded-2xl border border-line bg-surface-solid p-4 space-y-3">
        <div className="text-xs font-mono text-muted">输出单位四元数 geometry_msgs/msg/Quaternion</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
          {(['x', 'y', 'z', 'w'] as const).map((k) => (
            <div key={k} className="rounded-xl bg-surface-subtle border border-line p-3">
              <div className="text-xs text-muted uppercase">{k}</div>
              <div className="text-sm font-bold text-life mt-0.5">{q[k].toFixed(6)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
