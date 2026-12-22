import { useState } from 'react';
import { db, deleteInsight, setPinned, useLive } from '../db';
import { insightBasename, insightMarkdown, insightToPrintDoc } from '../exportDoc';
import { bibleRefs, formatLong, plainText } from '../model';
import { back, go } from '../router';
import { Icon } from '../ui/Icons';
import { InkView } from '../ui/Ink';
import { usePdf } from '../ui/usePdf';
import { ActionSheet, saveFile, toast } from '../ui/parts';

/** One insight, set quietly like a page. A tap on the text opens it for writing. */
export function Lesen({ id }: { id: string }) {
  const insight = useLive(() => db.insights.get(id).then((x) => x ?? null), [id]);
  const book = useLive(async () => (insight ? db.books.get(insight.bookId) : undefined), [insight?.bookId]);
  const [menu, setMenu] = useState(false);
  const [exp, setExp] = useState(false);
  const pdf = usePdf(exp, () =>
    insight ? { doc: insightToPrintDoc(insight, book ?? undefined), name: insightBasename(insight, book ?? undefined) } : null,
  );
  if (insight === undefined) return null;
  if (!insight) {
    return (
      <div className="view">
        <div className="v-top">
          <button type="button" className="ibtn gold-i" aria-label="Zurück" onClick={() => go('/erkenntnisse', true)}>
            <Icon name="back" size={26} />
          </button>
        </div>
        <p className="empty pad">Diese Erkenntnis gibt es nicht mehr.</p>
      </div>
    );
  }
  const refs = bibleRefs(insight.html);
  const edit = () => go(`/schreiben?id=${insight.id}`);

  return (
    <div className="view">
      <div className="v-top">
        <button type="button" className="ibtn gold-i" aria-label="Zurück" onClick={() => back('/erkenntnisse')}>
          <Icon name="back" size={26} />
        </button>
        <span className="v-acts">
          <button
            type="button"
            className={`ibtn gold-i${insight.pinned ? ' on' : ''}`}
            aria-label={insight.pinned ? 'Lösen' : 'Anheften'}
            aria-pressed={insight.pinned}
            onClick={() => {
              void setPinned(insight.id, !insight.pinned);
              toast(insight.pinned ? 'Gelöst' : 'Angeheftet');
            }}
          >
            <Icon name="pin" />
          </button>
          <button
            type="button"
            className="ibtn gold-i"
            aria-label="Exportieren"
            onClick={() => setExp(true)}
          >
            <Icon name="exp" />
          </button>
          <button type="button" className="ibtn gold-i" aria-label="Mehr" onClick={() => setMenu(true)}>
            <Icon name="dots" />
          </button>
        </span>
        <button type="button" className="v-src" onClick={() => book && go(`/buch/${book.id}`)}>
          {book?.title}
        </button>
      </div>
      <article className="ed-page v" onClick={edit}>
        <p className="ed-date">
          {formatLong(new Date(insight.createdAt))}
          {book?.author ? ` · ${book.author}` : ''}
        </p>
        {insight.title && <h1 className="ed-title">{insight.title}</h1>}
        {/* Only handwriting: no empty line above it. */}
        {plainText(insight.html).trim() && <div className="ed-body" dangerouslySetInnerHTML={{ __html: insight.html }} />}
        {insight.ink && <InkView ink={insight.ink} />}
        {refs.length > 0 && (
          <p className="refs">
            {refs.map((r) => (
              <span key={r} className="ref">
                {r}
              </span>
            ))}
          </p>
        )}
      </article>
      {exp && (
        <ActionSheet
          title="Exportieren"
          onClose={() => setExp(false)}
          actions={[
            { label: 'Als PDF sichern', icon: 'note', run: pdf },
            {
              label: 'Als Text exportieren (Markdown)',
              icon: 'page',
              run: () => void saveFile(`${insightBasename(insight, book)}.md`, insightMarkdown(insight, book)),
            },
          ]}
        />
      )}
      {menu && (
        <ActionSheet
          title={insight.title || 'Erkenntnis'}
          onClose={() => setMenu(false)}
          actions={[
            { label: 'Bearbeiten', icon: 'edit', run: edit },
            {
              label: 'Erkenntnis löschen',
              icon: 'del',
              danger: 'Diese Erkenntnis wird gelöscht.',
              run: async () => {
                await deleteInsight(insight.id);
                toast('Gelöscht');
                back('/erkenntnisse');
              },
            },
          ]}
        />
      )}
    </div>
  );
}
