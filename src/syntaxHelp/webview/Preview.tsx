import { Fragment } from 'react';

import type { Cell, Inline, Preview } from '../items';

/** 「できあがり」の見本 */
export function PreviewView({ preview: p }: { preview: Preview }) {
  switch (p.type) {
    case 'heading':
      return <div className="p-heading">{p.text}</div>;
    case 'text':
      return (
        <>
          {p.lines.map((line, i) => (
            <div key={i}>
              <InlineView parts={line} />
            </div>
          ))}
        </>
      );
    case 'list':
      return (
        <>
          {p.items.map((item, i) => (
            <div key={i} className={item.depth ? 'p-item nested' : 'p-item'}>
              <span className="p-marker">{item.marker}</span>
              <div>
                <InlineView parts={item.text} />
                {item.body && <div>{item.body}</div>}
              </div>
            </div>
          ))}
          {p.after && <div>{p.after}</div>}
        </>
      );
    case 'table':
      return (
        <>
          <Caption text={p.caption} />
          <table>
            <thead>
              {p.head.map((row, i) => (
                <Row key={i} cells={row} tag="th" />
              ))}
            </thead>
            <tbody>
              {p.rows.map((row, i) => (
                <Row key={i} cells={row} tag="td" />
              ))}
            </tbody>
          </table>
        </>
      );
    case 'pages':
      return (
        <>
          {p.pages.map((page, i) => (
            <Fragment key={i}>
              {i > 0 && <div className="p-break">ここでページが変わる</div>}
              <PreviewView preview={page} />
            </Fragment>
          ))}
        </>
      );
    case 'code':
      return (
        <>
          {p.caption && <div>{p.caption}</div>}
          <pre>{p.text}</pre>
        </>
      );
    case 'callout':
      return (
        <div className="p-callout">
          <strong>{p.title}</strong>
          <div>{p.text}</div>
        </div>
      );
    case 'image':
      return (
        <>
          <div className="p-image">画像</div>
          <Caption text={p.caption} />
        </>
      );
    case 'flow':
      return (
        <>
          <div className="p-flow">
            {p.boxes.map((box, i) => (
              <Fragment key={box}>
                {i > 0 && <span>→</span>}
                <span className="p-box">{box}</span>
              </Fragment>
            ))}
          </div>
          <Caption text={p.caption} />
        </>
      );
    case 'ipo':
      return (
        <>
          <Caption text={p.caption} />
          <div className="p-ipo">
            <div className="p-ipo-title">
              <strong>機能名</strong>
              <span>{p.module}</span>
              <strong>処理名</strong>
              <span>{p.process}</span>
            </div>
            <div className="p-ipo-body">
              <strong>入力</strong>
              <strong>処理</strong>
              <strong>出力</strong>
              <div>• {p.input}</div>
              <div>
                {p.steps.map((step, i) => (
                  <div key={i}>
                    ({i + 1}) {step}
                  </div>
                ))}
              </div>
              <div>• {p.output}</div>
            </div>
          </div>
        </>
      );
    case 'formula':
      return (
        <div className="p-formula">
          <i>{p.text}</i>
          <span>{p.number}</span>
        </div>
      );
    case 'note':
      return <div>{p.text}</div>;
  }
}

function Caption({ text }: { text?: string }) {
  return text ? <div className="p-caption">{text}</div> : null;
}

function InlineView({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((part, i) => {
        if (typeof part === 'string') return <Fragment key={i}>{part}</Fragment>;
        if ('bold' in part) return <strong key={i}>{part.bold}</strong>;
        if ('code' in part) return <code key={i}>{part.code}</code>;
        return (
          <span key={i} className="p-link">
            {part.link}
          </span>
        );
      })}
    </>
  );
}

function Row({ cells, tag: Tag }: { cells: Cell[]; tag: 'th' | 'td' }) {
  return (
    <tr>
      {cells.map((cell, i) => {
        const c = typeof cell === 'string' ? { text: cell } : cell;
        return (
          <Tag key={i} rowSpan={c.rowSpan} colSpan={c.colSpan} className={c.align}>
            {c.text}
          </Tag>
        );
      })}
    </tr>
  );
}
