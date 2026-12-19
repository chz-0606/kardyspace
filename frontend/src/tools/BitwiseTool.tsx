import { useState } from 'react';

type BitWidth = 8 | 16 | 32;

function getMask(width: BitWidth): number {
  return width === 32 ? 0xffffffff : (1 << width) - 1;
}

function clampUnsigned(val: number, width: BitWidth): number {
  return ((val >>> 0) & getMask(width)) >>> 0;
}

function countOnes(unsigned: number): number {
  let x = unsigned >>> 0;
  let count = 0;
  while (x !== 0) {
    count += x & 1;
    x >>>= 1;
  }
  return count;
}

/**
 * 进制与位运算可视化器
 * - 完整兼容 8 / 16 / 32 位无符号 uint 与二进制补码 int（已修复 32 位最高位溢出）
 * - 支持直接键入十六进制 / 十进制数值，或点击任意位格子即时翻转 0/1
 */
export default function BitwiseTool() {
  const [width, setWidth] = useState<BitWidth>(8);
  const [value, setValue] = useState<number>(0b0101_1010);
  const [rawInput, setRawInput] = useState<string>('');
  const [inputErr, setInputErr] = useState<string>('');

  const unsigned = clampUnsigned(value, width);
  const signBit = width === 32 ? 0x80000000 : 1 << (width - 1);
  const signed =
    (unsigned & signBit) !== 0
      ? unsigned - (width === 32 ? 0x100000000 : 1 << width)
      : unsigned;

  const toggleBit = (bitIndex: number) => {
    const bitMask = (1 << bitIndex) >>> 0;
    setValue(clampUnsigned(unsigned ^ bitMask, width));
  };

  const applyRawInput = () => {
    const text = rawInput.trim().replace(/_/g, '');
    if (!text) return;
    if (!/^(-?0x[0-9a-f]+|-?0b[01]+|-?\d+)$/i.test(text)) {
      setInputErr('请输入 0x 十六进制、0b 二进制或十进制整数');
      return;
    }
    try {
      const negative = text.startsWith('-');
      const absText = negative ? text.slice(1) : text;
      const big = negative ? -BigInt(absText) : BigInt(absText);
      const maskBig = BigInt(getMask(width));
      const lowBits = Number(big & maskBig);
      setInputErr('');
      setValue(clampUnsigned(lowBits, width));
    } catch {
      setInputErr('数值格式无效');
    }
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
                setValue((v) => clampUnsigned(v, w));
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
            onClick={() => setValue(clampUnsigned(unsigned << 1, width))}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface-solid font-mono cursor-pointer"
          >
            &lt;&lt; 1
          </button>
          <button
            type="button"
            onClick={() => setValue(clampUnsigned(unsigned >>> 1, width))}
            className="px-3 py-1.5 rounded-lg border border-line bg-surface-solid font-mono cursor-pointer"
          >
            &gt;&gt; 1
          </button>
          <button
            type="button"
            onClick={() => setValue(clampUnsigned(~unsigned, width))}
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

      {/* 快速输入十进制 / 十六进制 / 二进制 */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyRawInput();
        }}
        className="flex flex-wrap items-center gap-2 text-xs"
      >
        <input
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder="快速填入数值，例如 0x80000000、0xFFFFFFFF、-1 或 0b1010"
          className="flex-1 min-w-[220px] rounded-xl border border-line bg-surface-solid px-3.5 py-2 font-mono text-ink outline-none focus:border-life"
        />
        <button
          type="submit"
          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-ink text-canvas font-semibold cursor-pointer"
        >
          载入位图
        </button>
        {inputErr && <span className="text-explore w-full">{inputErr}</span>}
      </form>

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
            {countOnes(unsigned)} / {width}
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
