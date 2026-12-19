import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b),
    );
    return Object.fromEntries(entries.map(([k, v]) => [k, sortKeysDeep(v)]));
  }
  return value;
}

export default function JsonYamlTool() {
  const [raw, setRaw] = useState('{"site":"Kardy Space","theme":"morning-light","modules":["calendar","shelf","drop"]}');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const transform = (mode: 'pretty' | 'minify' | 'sort') => {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (mode === 'minify') {
        setRaw(JSON.stringify(parsed));
      } else if (mode === 'sort') {
        setRaw(JSON.stringify(sortKeysDeep(parsed), null, 2));
      } else {
        setRaw(JSON.stringify(parsed, null, 2));
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'JSON 解析失败');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => transform('pretty')}
          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-ink text-canvas text-xs font-semibold cursor-pointer"
        >
          格式化 (2 空格)
        </button>
        <button
          type="button"
          onClick={() => transform('minify')}
          className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-line bg-surface-solid text-xs font-medium text-ink cursor-pointer"
        >
          压缩单行
        </button>
        <button
          type="button"
          onClick={() => transform('sort')}
          className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-line bg-surface-solid text-xs font-medium text-ink cursor-pointer"
        >
          键名排序
        </button>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard?.writeText(raw);
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          }}
          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-line bg-surface-subtle text-xs text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-life" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      {error && <p className="text-xs text-explore font-mono">解析错误：{error}</p>}
      <textarea
        rows={12}
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        className="w-full rounded-xl border border-line bg-surface-solid p-4 text-sm font-mono text-ink outline-none focus:border-life"
      />
    </div>
  );
}
