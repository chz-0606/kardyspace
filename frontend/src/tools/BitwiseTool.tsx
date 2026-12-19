import { useState } from 'react';

type BitWidth = 8 | 16 | 32;

/**
 * 进制与位运算可视化器（单片机寄存器调试神器）
 * - 明确标示位宽（8/16/32 位）、无符号值与二进制补码有符号值
 * - 点击任意位格子直接翻转 0/1，实时更新十进制与十六进制
 */
export default function BitwiseTool() {
  const [width, setWidth] = useState<BitWidth>(8);
  const [value, setValue] = useState<number>(0b0101_1010);

  const mask = width === 32 ? 0xffffffff : (1 << width) - 1;
  const unsigned = (value >>> 0) & mask;
  const signBit = width === 32 ? 0x80000000 : 1 << (width - 1);
  const signed = (unsigned & signBit) !== 0 ? unsigned - (width === 32 ? 0x100000000 : 1 << width) : unsigned;

  const toggleBit = (bitIndex: number) => {
    setValue(((unsigned ^ (1 << bitIndex)) >>> 0) & mask);
  };

  const bits = Array.from({ length: width }, (_, idx) => width - 1 - idx);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-line bg-surface-subtle p-1 text-xs">
          {([8, 16, 32] as BitWidth[]).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => {
                setWidth(w);
                setValue((v) => (v >>> 0) & (w === 32 ? 0xffffffff : (1 << w) - 1));
              }}
              className={`px-3 py-1.5 rounded-lg font-mono font-semibold cursor-pointer ${
                width === w ? 'bg-surface-solid text-ink shadow-xs' : 'text-muted'
              }`}
            >
              {w}-bit
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setValue(((unsigned << 1) >>> 0) & mask)}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface-solid font-mono cursor-pointer"
          >
            &lt;&lt; 1
          </button>
          <button
            type="button"
            onClick={() => setValue((unsigned >>> 1) & mask)}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface-solid font-mono cursor-pointer"
          >
            &gt;&gt; 1
          </button>
          <button
            type="button"
            onClick={() => setValue((~unsigned >>> 0) & mask)}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface-solid font-mono cursor-pointer"
          >
            ~ 按位取反
          </button>
          <button
            type="button"
            onClick={() => setValue(0)}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface-subtle text-muted cursor-pointer"
          >
            清零
          </button>
        </div>
      </div>

      {/* 结果汇总 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
        <div className="rounded-xl border border-line bg-surface-solid p-3">
          <div className="text-muted mb-1">HEX（十六进制）</div>
          <div className="text-sm font-bold text-explore">
            0x{unsigned.toString(16).toUpperCase().padStart(width / 4, '0')}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface-solid p-3">
          <div className="text-muted mb-1">DEC（无符号 uint{width}）</div>
          <div className="text-sm font-bold text-ink">{unsigned}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface-solid p-3">
          <div className="text-muted mb-1">DEC（补码 int{width}）</div>
          <div className="text-sm font-bold text-life">{signed}</div>
        </div>
        <div className="rounded-xl border border-line bg-surface-solid p-3">
          <div className="text-muted mb-1">置 1 位计数</div>
          <div className="text-sm font-bold text-ink">
            {unsigned.toString(2).split('').filter((c) => c === '1').length} / {width}
          </div>
        </div>
      </div>

      {/* 可点击位格子 */}
      <div className="rounded-xl border border-line bg-surface-subtle/70 p-4 space-y-2">
        <div className="text-xs text-muted">点击任意 Bit 格子翻转电平（高位在左，移位超出 {width} 位自动截断）：</div>
        <div className="grid grid-cols-8 gap-2">
          {bits.map((b) => {
            const on = ((unsigned >>> b) & 1) === 1;
            return (
              <button
                key={b}
                type="button"
                onClick={() => toggleBit(b)}
                className={`min-h-[46px] rounded-xl border font-mono flex flex-col items-center justify-center transition-all cursor-pointer ${
                  on
                    ? 'bg-life-soft border-life text-life font-bold shadow-xs'
                    : 'bg-surface-solid border-line text-muted hover:text-ink'
                }`}
              >
                <span className="text-[10px] opacity-70">B{b}</span>
                <span className="text-sm">{on ? '1' : '0'}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
