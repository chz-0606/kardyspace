import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export default function JsonYamlTool() {
  const [raw, setRaw] = useState('{"site":"Kardy","stations":7,"theme":"morning-light-gradient"}');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const transform = (mode: 'pretty' | 'minify') => {
    try {
      const parsed: unknown = JSON.parse(raw);
      setRaw(mode === 'pretty' ? JSON.stringify(parsed, null, 2) : JSON.stringify(parsed));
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
