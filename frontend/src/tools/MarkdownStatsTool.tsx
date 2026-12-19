import { useMemo, useState } from 'react';
import { marked } from 'marked';
import { SafeMarkdown } from '@/components/markdown/SafeMarkdown';

export default function MarkdownStatsTool() {
  const [md, setMd] = useState(
    `## 今日小记\n\n写下一点 Markdown，右侧会自动消毒预览并统计字数。\n\n\`\`\`ts\nconst greeting = 'Hello Kardy';\n\`\`\``,
  );
  const chars = [...md.replace(/\s/g, '')].length;
  const lines = md ? md.split(/\r?\n/).length : 0;
  const codeBlocks = useMemo(
    () => marked.lexer(md).filter((token) => token.type === 'code').length,
    [md],
  );
  const readMins = Math.max(1, Math.ceil(chars / 350));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-xs font-mono tabular-nums text-muted">
        <span className="px-2.5 py-1 rounded-lg bg-surface-subtle border border-line">非空白字符：{chars}</span>
        <span className="px-2.5 py-1 rounded-lg bg-surface-subtle border border-line">行数：{lines}</span>
        <span className="px-2.5 py-1 rounded-lg bg-surface-subtle border border-line">代码块：{codeBlocks}</span>
        <span className="px-2.5 py-1 rounded-lg bg-life-soft text-life">预计阅读约 {readMins} 分钟</span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea
          rows={12}
          value={md}
          onChange={(e) => setMd(e.target.value)}
          className="w-full rounded-xl border border-line bg-surface-solid p-4 text-sm font-mono text-ink outline-none focus:border-life"
        />
        <div className="rounded-xl border border-line bg-surface-solid p-4 overflow-y-auto max-h-[360px]">
          <SafeMarkdown content={md} />
        </div>
      </div>
    </div>
  );
}
