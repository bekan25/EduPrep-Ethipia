import { Fragment, type ReactNode } from 'react';

function decodeEntities(value: string): string {
  return value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ');
}

function normalizeMarkdown(value: string): string {
  return decodeEntities(value)
    // Some providers return Markdown punctuation escaped as plain text (\\*\\*, \\#, \\|).
    .replace(/\\\\([*_#|>])/g, '$1')
    // Restore structure when the model sends an entire answer as one long line.
    .replace(/[ \\t]+(?=#{1,3}\\s)/g, '\\n')
    .replace(/[ \\t]+(?=(?:\\*\\*)?(?:Direct answer|Explanation|Worked example|Key points|Common mistakes|Quick check)(?:\\*\\*)?\\s*:)/gi, '\\n\\n')
    .replace(/[ \\t]+(?=\\d+[.)]\\s+)/g, '\\n')
    .replace(/[ \\t]+(?=[-*•]\\s+)/g, '\\n')
    .replace(/[ \\t]+(---)[ \\t]+/g, '\\n$1\\n')
    .replace(/\\r\\n?/g, '\\n')
    .replace(/[ \\t]{2,}/g, ' ')
    .trim();
}

function inlineParts(value: string): ReactNode[] {
  return value.split(/(\\\\\([^)]*\\\\\)|\\\\\[[^\]]*\\\\\]|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((part, index) => {
    if ((part.startsWith('\\(') && part.endsWith('\\)')) || (part.startsWith('\\[') && part.endsWith('\\]'))) {
      return <code key={index} className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[0.92em] text-[var(--text-accent)]">{cleanMath(part.slice(2, -2))}</code>;
    }
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index} className="font-semibold text-[var(--text-primary)]">{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index} className="rounded-md bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[0.9em] text-[var(--text-accent)]">{part.slice(1, -1)}</code>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}
function cleanMath(value: string): string {
  return value
    .replace(/\\\\/g, ' ')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\quad|\\qquad/g, '   ')
    .replace(/\\,/g, ' ')
    .replace(/\\;/g, ' ')
    .replace(/\\!/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Safe Markdown subset for AI answers, including compact display-math blocks. */
export function FormattedAnswer({ text, compact = false }: { text: string; compact?: boolean }) {
  const normalized = normalizeMarkdown(text)
    .replace(/\\\[\s*/g, '\\[')
    .replace(/\s*\\\]/g, '\\]')
    .replace(/\\\(\s*/g, '\\(')
    .replace(/\s*\\\)/g, '\\)')
    .replace(/\r/g, '');
  const lines = normalized.split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) { index += 1; continue; }

    if (line === '\\[' || line.startsWith('\\[')) {
      let math = line.slice(2).trim();
      if (math.endsWith('\\]')) math = math.slice(0, -2).trim();
      else {
        index += 1;
        while (index < lines.length && !lines[index].trim().includes('\\]')) {
          math += ' ' + lines[index].trim();
          index += 1;
        }
        if (index < lines.length) {
          math += ' ' + lines[index].trim().replace('\\]', '').trim();
          index += 1;
        }
      }
      const expression = cleanMath(math);
      if (expression) {
        blocks.push(
          <div key={blocks.length} className="my-3 overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-center">
            <code className="whitespace-pre-wrap break-words font-mono text-sm font-semibold leading-relaxed text-[var(--text-accent)] sm:text-base">{expression}</code>
          </div>,
        );
      }
      continue;
    }

    if (line.startsWith('\\(') && line.endsWith('\\)')) {
      blocks.push(<code key={blocks.length} className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[0.92em] text-[var(--text-accent)]">{cleanMath(line.slice(2, -2))}</code>);
      index += 1;
      continue;
    }

    if (line.startsWith('```')) {
      const language = line.slice(3).trim();
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(
        <pre key={blocks.length} className="my-2 max-w-full overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed">
          {language && <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{language}</span>}
          <code className="font-mono">{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    if (/^#{1,3}\s+/.test(line)) {
      const level = line.match(/^#+/)?.[0].length || 2;
      const heading = line.replace(/^#{1,3}\s+/, '');
      const className = level === 1
        ? 'mt-4 text-base font-bold text-[var(--text-primary)]'
        : level === 2
          ? 'mt-4 text-sm font-bold text-[var(--text-primary)]'
          : 'mt-3 text-sm font-semibold text-[var(--text-primary)]';
      blocks.push(<h3 key={blocks.length} className={className}>{inlineParts(heading)}</h3>);
      index += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*•]\s+/.test(lines[index])) {
        items.push(lines[index].trim().replace(/^[-*•]\s+/, ''));
        index += 1;
      }
      blocks.push(<ul key={blocks.length} className="my-2 list-disc space-y-1.5 pl-5 marker:text-[var(--text-accent)]">
        {items.map((item, itemIndex) => <li key={itemIndex}>{inlineParts(item)}</li>)}
      </ul>);
      continue;
    }

    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
        items.push(lines[index].trim().replace(/^\d+[.)]\s+/, ''));
        index += 1;
      }
      blocks.push(<ol key={blocks.length} className="my-2 list-decimal space-y-1.5 pl-5 marker:font-semibold marker:text-[var(--text-accent)]">
        {items.map((item, itemIndex) => <li key={itemIndex}>{inlineParts(item)}</li>)}
      </ol>);
      continue;
    }

    if (/^>\s?/.test(line)) {
      blocks.push(<blockquote key={blocks.length} className="my-2 border-l-2 border-[var(--text-accent)] pl-3 text-[var(--text-secondary)]">{inlineParts(line.replace(/^>\s?/, ''))}</blockquote>);
      index += 1;
      continue;
    }

    if (/^(---|___|\*\*\*)$/.test(line)) {
      blocks.push(<hr key={blocks.length} className="my-3 border-[var(--border-subtle)]" />);
      index += 1;
      continue;
    }

    blocks.push(<p key={blocks.length} className="my-2 leading-7">{inlineParts(line)}</p>);
    index += 1;
  }

  return <div className={compact ? 'space-y-1 text-sm leading-relaxed' : 'space-y-1 text-sm leading-relaxed'}>{blocks}</div>;
}
