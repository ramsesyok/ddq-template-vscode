import { useEffect, useState } from 'react';

import { CATEGORIES, type CategoryId, type SyntaxItem } from '../items';
import type { ToSyntaxHelp } from '../messages';
import { searchItems } from '../search';
import { PreviewView } from './Preview';
import { vscode } from './vscodeApi';

type View = { query: string; category: CategoryId | 'all'; open?: string };

export function SyntaxHelp() {
  // タブを隠すと画面は捨てられるので、見ていたところを VSCode に預けておく
  const [view, setView] = useState<View>(
    () => (vscode().getState() as View | undefined) ?? { query: '', category: 'all' }
  );
  const [status, setStatus] = useState<ToSyntaxHelp>();

  useEffect(() => {
    vscode().setState(view);
  }, [view]);

  useEffect(() => {
    const receive = (event: MessageEvent<ToSyntaxHelp>) => {
      if (event.data?.type === 'status') setStatus(event.data);
    };
    window.addEventListener('message', receive);
    vscode().postMessage({ type: 'ready' });
    return () => window.removeEventListener('message', receive);
  }, []);

  const items = searchItems(view.query, view.category);
  const searching = view.query.trim() !== '';

  return (
    <main>
      <header>
        <label>
          やりたいことで探す
          <input
            type="search"
            value={view.query}
            placeholder="例: 表、結合、改ページ"
            onChange={(e) => setView({ ...view, query: e.target.value })}
          />
        </label>
        <div className="categories">
          {[{ id: 'all' as const, name: 'すべて' }, ...CATEGORIES].map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={!searching && view.category === id}
              onClick={() => setView({ ...view, query: '', category: id })}
            >
              {name}
            </button>
          ))}
        </div>
        <div role="status" className={status?.error ? 'status error' : 'status'}>
          {status?.message}
        </div>
      </header>
      {items.length === 0 && (
        <p className="empty">当てはまる書き方がありません。別の言葉で探すか、「すべて」を選んでください。</p>
      )}
      {items.map((item) => (
        <Item
          key={item.id}
          item={item}
          open={view.open === item.id}
          toggle={() => setView({ ...view, open: view.open === item.id ? undefined : item.id })}
        />
      ))}
    </main>
  );
}

function Item({ item, open, toggle }: { item: SyntaxItem; open: boolean; toggle: () => void }) {
  return (
    <section className={open ? 'item open' : 'item'}>
      <h2>
        <button type="button" aria-expanded={open} onClick={toggle}>
          <span aria-hidden="true" className="mark">
            {open ? '▾' : '▸'}
          </span>
          <span className="title">{item.title}</span>
          {item.kind === 'ddq' && <span className="badge">DDQ 独自</span>}
        </button>
      </h2>
      {open && (
        <div className="detail">
          <h3>できあがり</h3>
          <div className="preview">
            <PreviewView preview={item.preview} />
          </div>
          <h3>書き方</h3>
          <pre className="source">{item.source}</pre>
          <p>{item.note}</p>
          <div className="actions">
            <button
              type="button"
              className="primary"
              onClick={() => vscode().postMessage({ type: 'insert', id: item.id })}
            >
              原稿に挿入
            </button>
            <button type="button" onClick={() => vscode().postMessage({ type: 'copy', id: item.id })}>
              コピー
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
