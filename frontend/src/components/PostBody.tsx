/**
 * A blog post's readable text (2026-11-19), as Proovd keeps it: headings,
 * paragraphs, quotes, list items and code, each only words. Drawn as plain
 * React text, so nothing a blog wrote can be anything on the page but words.
 * Admin previews a post with it; a Founder reads one with it.
 */

import type { PostBlock } from '@proovd/shared';
import './post-body.css';

type Group = { kind: 'bullet' | 'number'; items: string[] } | PostBlock;

/** List items that follow one another are one list. */
function grouped(body: readonly PostBlock[]): Group[] {
  const out: Group[] = [];
  for (const block of body) {
    const last = out.at(-1);
    if ((block.kind === 'bullet' || block.kind === 'number') && last && 'items' in last && last.kind === block.kind) last.items.push(block.text);
    else if (block.kind === 'bullet' || block.kind === 'number') out.push({ kind: block.kind, items: [block.text] });
    else out.push(block);
  }
  return out;
}

export function PostBody({ body, className }: { body: readonly PostBlock[]; className?: string }) {
  return (
    <div className={`post-body${className ? ` ${className}` : ''}`}>
      {grouped(body).map((group, at) => {
        if ('items' in group) {
          const items = group.items.map((item, index) => <li key={index}>{item}</li>);
          return group.kind === 'number' ? <ol key={at}>{items}</ol> : <ul key={at}>{items}</ul>;
        }
        if (group.kind === 'heading') return <h3 key={at}>{group.text}</h3>;
        if (group.kind === 'quote') return <blockquote key={at}><p>{group.text}</p></blockquote>;
        if (group.kind === 'code') return <pre key={at}><code>{group.text}</code></pre>;
        return <p key={at}>{group.text}</p>;
      })}
    </div>
  );
}
