import React, { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

interface MathMarkdownProps {
  text: string;
  className?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInlineFormatting(text: string): string {
  // 先处理行内公式 $...$
  const parts: string[] = [];
  let lastIndex = 0;
  const regex = /\$([^$\n]+?)\$/g;
  let match: RegExpExecArray | null;

  const formatPlain = (plain: string) => {
    let html = escapeHtml(plain);
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold text-zinc-900">$1</strong>');
    html = html.replace(/`([^`]+?)`/g, '<code class="px-1 py-0.5 rounded bg-zinc-100 text-zinc-800 text-[0.9em]">$1</code>');
    return html;
  };

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(formatPlain(text.slice(lastIndex, match.index)));
    }
    const expr = match[1].trim();
    try {
      parts.push(
        katex.renderToString(expr, {
          displayMode: false,
          throwOnError: false,
          strict: false,
        })
      );
    } catch {
      parts.push(escapeHtml(match[0]));
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(formatPlain(text.slice(lastIndex)));
  }
  return parts.join('');
}

export const MathMarkdown: React.FC<MathMarkdownProps> = ({ text, className = '' }) => {
  const html = useMemo(() => {
    if (!text) return '';
    // 先切分块级公式 $$...$$
    const segments = text.split(/(\$\$[\s\S]*?\$\$)/g);
    const rendered = segments.map((seg) => {
      if (seg.startsWith('$$') && seg.endsWith('$$') && seg.length >= 4) {
        const expr = seg.slice(2, -2).trim();
        try {
          return katex.renderToString(expr, {
            displayMode: true,
            throwOnError: false,
            strict: false,
          });
        } catch {
          return escapeHtml(seg);
        }
      }
      // 按行处理段落与换行
      const lines = seg.split('\n');
      return lines
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return '<div class="h-1.5"></div>';
          return `<div class="leading-relaxed">${renderInlineFormatting(line)}</div>`;
        })
        .join('');
    });
    return rendered.join('');
  }, [text]);

  return (
    <div
      className={`math-content text-zinc-800 break-words ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
