import { useMemo } from 'react';
import { renderSafeMarkdown, type TocHeading } from '@/lib/sanitize';

interface SafeMarkdownProps {
  content: string;
  onHeadings?: (headings: TocHeading[]) => void;
}

/**
 * 经过 DOMPurify 安全消毒的 Markdown 正文渲染器
 */
export function SafeMarkdown({ content }: SafeMarkdownProps) {
  const { html } = useMemo(() => renderSafeMarkdown(content), [content]);

  return (
    <div
      className="prose-kardy text-[15px]"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
