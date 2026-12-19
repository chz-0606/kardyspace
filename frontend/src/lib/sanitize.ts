import DOMPurify from 'dompurify';
import { marked } from 'marked';

/**
 * 安全 Markdown 渲染工具
 * - 使用 marked 解析 Markdown，再经过 DOMPurify 严格消毒，彻底拦截 XSS
 * - 链接协议白名单仅允许 http / https / mailto / 站内相对路径
 * - 为标题自动生成锚点 ID，支持图书馆长笔记左侧目录定位
 */

export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export function renderSafeMarkdown(md: string): { html: string; headings: TocHeading[] } {
  const headings: TocHeading[] = [];
  let headingSeq = 0;

  const renderer = new marked.Renderer();
  renderer.heading = ({ tokens, depth }) => {
    const text = tokens.map((t) => ('text' in t && typeof t.text === 'string' ? t.text : '')).join('');
    headingSeq += 1;
    const id = `sec-${headingSeq}`;
    if (depth === 2 || depth === 3) {
      headings.push({ id, text, level: depth });
    }
    return `<h${depth} id="${id}">${text}</h${depth}>`;
  };

  const rawHtml = marked.parse(md || '', {
    renderer,
    gfm: true,
    breaks: true,
    async: false,
  }) as string;

  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|\/|#)/i,
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'style'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });

  return { html: cleanHtml, headings };
}
