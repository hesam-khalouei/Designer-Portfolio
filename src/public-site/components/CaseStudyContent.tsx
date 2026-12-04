import type { ReactNode } from "react";

function inline(text: string): ReactNode[] {
  const pattern = /(\[([^\]]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|\*(.+?)\*)/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));

    if (match[2] && match[3]) {
      const url = match[3];
      if (/^https?:\/\//i.test(url)) {
        nodes.push(<a key={match.index} href={url} target="_blank" rel="noopener noreferrer">{match[2]}</a>);
      } else {
        nodes.push(match[2]);
      }
    } else if (match[4]) {
      nodes.push(<strong key={match.index}>{match[4]}</strong>);
    } else if (match[5]) {
      nodes.push(<em key={match.index}>{match[5]}</em>);
    }

    cursor = pattern.lastIndex;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export function CaseStudyContent({ value }: { value: string }) {
  const lines = value.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push(<p key={`p-${blocks.length}`}>{inline(paragraph.join(" "))}</p>);
      paragraph = [];
    }
  };

  const flushList = () => {
    if (list.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`}>
          {list.map((item, index) => <li key={index}>{inline(item)}</li>)}
        </ul>
      );
      list = [];
    }
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    const item = /^[-*]\s+(.+)$/.exec(trimmed);

    if (heading) {
      flushParagraph();
      flushList();
      const content = inline(heading[2]);
      const key = `h-${blocks.length}`;
      if (heading[1].length === 1) blocks.push(<h3 key={key}>{content}</h3>);
      else if (heading[1].length === 2) blocks.push(<h4 key={key}>{content}</h4>);
      else blocks.push(<h5 key={key}>{content}</h5>);
    } else if (item) {
      flushParagraph();
      list.push(item[1]);
    } else if (!trimmed) {
      flushParagraph();
      flushList();
    } else {
      flushList();
      paragraph.push(trimmed);
    }
  });

  flushParagraph();
  flushList();

  return <div className="case-rich-content">{blocks}</div>;
}
