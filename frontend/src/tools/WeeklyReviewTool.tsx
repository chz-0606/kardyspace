import { useEffect, useState } from 'react';
import { Copy, Check, Sparkles, Trash2 } from 'lucide-react';

const DRAFT_KEY = 'kardy-tool-weekly-review';
const TEMPLATE = `## 本周复盘（${new Date().toISOString().slice(0, 10)}）

1. 这周完成了哪件最有成就感的事？
- 

2. 哪里花了最多时间，下次怎么避坑？
- 

3. 下次打开电脑，第一步具体做什么？
- `;

export default function WeeklyReviewTool() {
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(DRAFT_KEY) || '';
    } catch {
      return '';
    }
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, text);
    } catch {
      // 忽略无痕模式限制
    }
  }, [text]);

  const nonSpaceChars = [...text.replace(/\s/g, '')].length;

  const copyMd = async () => {
    await navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setText((prev) => (prev ? `${prev}\n\n${TEMPLATE}` : TEMPLATE))}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-life-soft text-life border border-life/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> 插入每周三问模板
          </button>
          <button
            type="button"
            onClick={copyMd}
            disabled={!text.trim()}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-line bg-surface-solid text-xs font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-life" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制 Markdown' : '复制 Markdown'}
          </button>
          <button
            type="button"
            onClick={() => setText('')}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-line bg-surface-subtle text-xs text-muted hover:text-ink inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> 清空
          </button>
        </div>
        <span className="font-mono text-xs tabular-nums text-muted">
          {nonSpaceChars} 个非空白字符 · 草稿仅存当前浏览器
        </span>
      </div>

      <textarea
        rows={11}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="点上方「插入每周三问模板」或直接写下这一周的思考..."
        className="w-full rounded-xl border border-line bg-surface-solid p-4 text-sm leading-relaxed text-ink outline-none focus:border-life resize-y font-mono"
      />
    </div>
  );
}
