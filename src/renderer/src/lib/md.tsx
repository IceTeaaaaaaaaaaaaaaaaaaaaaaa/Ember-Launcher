// A tiny Markdown renderer for release notes: headings, lists, bold, code and links.
import { Fragment } from "react";
import { call } from "../api";

function inline(s: string, key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={key + i++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={key + i++}>{t.slice(1, -1)}</code>);
    else {
      const [, label, href] = t.match(/\[([^\]]+)\]\(([^)]+)\)/)!;
      out.push(
        <a key={key + i++} className="link" onClick={() => /^https:\/\//.test(href) && void call("external", href)}>
          {label}
        </a>,
      );
    }
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (!list.length) return;
    blocks.push(
      <ul key={"ul" + blocks.length}>
        {list.map((l, i) => (
          <li key={i}>{inline(l, `li${blocks.length}-${i}-`)}</li>
        ))}
      </ul>,
    );
    list = [];
  };
  for (const raw of lines) {
    const l = raw.trim();
    const bullet = l.match(/^[-*+]\s+(.*)$/);
    if (bullet) {
      list.push(bullet[1]);
      continue;
    }
    flush();
    if (!l) continue;
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) blocks.push(<h4 key={blocks.length}>{inline(h[2], "h" + blocks.length)}</h4>);
    else blocks.push(<p key={blocks.length}>{inline(l, "p" + blocks.length)}</p>);
  }
  flush();
  return <div className="md">{blocks.length ? blocks.map((b, i) => <Fragment key={i}>{b}</Fragment>) : <p className="muted">No release notes.</p>}</div>;
}
