import { useMemo, useState, type ReactNode } from "react";
import { toRomaji } from "wanakana";
import { useStudy } from "../data";
import type { Nav } from "../nav";
import { isMature, humanInterval } from "../lib/srs";
import { normalizeEs } from "../lib/answer";
import type { CardKind, Kana, MinedCard, SrsCard } from "../lib/types";
import type { ContentItem } from "../lib/content";
import ItemFace, { sayItem } from "../components/ItemFace";
import { Sheet } from "../ui";
import type { DrillRef } from "./Drill";

type Section = "kana" | "vocab" | "kanji" | "grammar" | "phrase" | "mined";
type Status = "new" | "learning" | "mature";
type Filter = "all" | Status;

const SECTIONS: { id: Section; label: string }[] = [
  { id: "kana", label: "Kana" },
  { id: "vocab", label: "Palabras" },
  { id: "kanji", label: "Kanji" },
  { id: "grammar", label: "Gramática" },
  { id: "phrase", label: "Frases" },
  { id: "mined", label: "De escenas" },
];

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Todo" },
  { id: "new", label: "Por aprender" },
  { id: "learning", label: "Aprendiendo" },
  { id: "mature", label: "Dominadas" },
];

const STATUS_TEXT: Record<Status, string> = { new: "Por aprender", learning: "Aprendiendo", mature: "Dominada" };

interface Detail {
  ref: string;
  kind: CardKind;
  content: ContentItem | null;
  mined?: MinedCard;
}

function Group({
  title,
  refs,
  status,
  onDrill,
  onWrite,
  children,
}: {
  title: string;
  refs: DrillRef[];
  status: (ref: string) => Status;
  onDrill: (refs: DrillRef[], title: string) => void;
  onWrite?: (refs: DrillRef[]) => void;
  children: ReactNode;
}) {
  const got = refs.filter((r) => status(r.ref) !== "new").length;
  return (
    <section className="card album-group">
      <div className="row album-head">
        <h3>{title}</h3>
        <span className="muted small">
          {got}/{refs.length}
        </span>
        <span className="spacer" />
        {onWrite && (
          <button className="btn sm ghost" onClick={() => onWrite(refs)} disabled={!refs.length}>
            Escribir
          </button>
        )}
        <button className="btn sm" onClick={() => onDrill(refs, title)} disabled={!refs.length}>
          Practicar
        </button>
      </div>
      {children}
    </section>
  );
}

/**
 * Everything in the course, grouped like a sticker album: what you already
 * have (learning / mastered) and what is still missing. Any group can be
 * practised on its own.
 */
export default function Album({ nav }: { nav: Nav }) {
  const { cur, index, cards, mined, settings } = useStudy();
  const [section, setSection] = useState<Section>("kana");
  const [filter, setFilter] = useState<Filter>("all");
  const [script, setScript] = useState<"hiragana" | "katakana">("hiragana");
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const rate = settings?.speechRate ?? 0.9;

  // The card that represents each item (vocab-rev is a second direction of the same word).
  const byRef = useMemo(() => {
    const m = new Map<string, SrsCard>();
    for (const c of cards) if (c.kind !== "vocab-rev" && !c.suspended) m.set(c.ref, c);
    return m;
  }, [cards]);
  const status = (ref: string): Status => {
    const c = byRef.get(ref);
    if (!c || c.fsrs.reps === 0) return "new";
    return isMature(c) ? "mature" : "learning";
  };
  const pass = (ref: string) => filter === "all" || status(ref) === filter;

  const drill = (refs: DrillRef[], title: string) => {
    if (!refs.length) return;
    nav.open({ kind: "drill", refs, title });
  };

  const open = (ref: string, kind: CardKind) =>
    setDetail({ ref, kind, content: kind === "mined" ? null : index.get(ref) ?? null, mined: mined.find((m) => m.id === ref) });

  if (!cur) return null;

  // ---- counts for the header ----
  const all: { ref: string }[] = [...cur.kana, ...cur.vocab, ...cur.kanji, ...cur.grammar, ...cur.phrases].map((x) => ({ ref: x.id }));
  const have = all.filter((x) => status(x.ref) !== "new").length;

  // ---- search ----
  const needle = normalizeEs(q);
  const matches = (...fields: string[]) =>
    !needle || fields.some((f) => normalizeEs(f).includes(needle) || normalizeEs(toRomaji(f)).includes(needle));

  const kanaCell = (k: Kana, col?: number) => (
    <button key={k.id} style={col ? { gridColumn: col } : undefined} className={`kcell ${status(k.id)}`} onClick={() => open(k.id, "kana")} aria-label={`${k.char}, ${k.romaji}, ${STATUS_TEXT[status(k.id)]}`}>
      <span className="jp">{k.char}</span>
      <small>{k.romaji}</small>
    </button>
  );

  /** Basic kana in the classic table: a column per vowel, so や・ゆ・よ and わ・を keep their gaps. */
  function gojuonCells(items: Kana[]) {
    return items.map((k) => {
      const v = "aiueo".indexOf(k.romaji.slice(-1));
      return kanaCell(k, k.romaji === "n" ? 1 : v + 1);
    });
  }

  function body() {
    switch (section) {
      case "kana": {
        const list = cur!.kana.filter((k) => k.script === script && pass(k.id) && matches(k.char, k.romaji));
        const groups: { title: string; items: Kana[] }[] = [
          { title: "Básicos", items: list.filter((k) => k.group.startsWith("grupo")) },
          { title: "Dakuten y handakuten", items: list.filter((k) => k.group.startsWith("Dakuten") || k.group.startsWith("Handakuten")) },
          { title: "Combinados", items: list.filter((k) => k.group.startsWith("Combinadas")) },
        ];
        return (
          <>
            <div className="seg" style={{ marginBottom: 12 }}>
              <button className={`chip ${script === "hiragana" ? "on" : ""}`} onClick={() => setScript("hiragana")}>
                <span className="jp">ひらがな</span> Hiragana
              </button>
              <button className={`chip ${script === "katakana" ? "on" : ""}`} onClick={() => setScript("katakana")}>
                <span className="jp">カタカナ</span> Katakana
              </button>
            </div>
            <button
              className="btn primary block"
              style={{ marginBottom: 14 }}
              onClick={() => drill(list.map((k) => ({ ref: k.id, kind: "kana" })), script === "hiragana" ? "Todo el hiragana" : "Todo el katakana")}
              disabled={!list.length}
            >
              Practicar todo el {script} ({list.length})
            </button>
            {groups
              .filter((g) => g.items.length)
              .map((g) => (
                <Group
                  status={status}
                  onDrill={drill}
                  onWrite={(refs) => nav.open({ kind: "write", refs: refs.map((r) => r.ref) })}
                  key={g.title}
                  title={g.title}
                  refs={g.items.map((k) => ({ ref: k.id, kind: "kana" }))}
                >
                  <div className={`kgrid ${g.title === "Combinados" ? "wide" : ""}`}>
                    {g.title === "Básicos" ? gojuonCells(g.items) : g.items.map((k) => kanaCell(k))}
                  </div>
                </Group>
              ))}
          </>
        );
      }
      case "vocab": {
        const list = cur!.vocab.filter((v) => pass(v.id) && matches(v.word, v.reading, v.meaning));
        const cats = [...new Set(list.map((v) => v.category))];
        return cats.map((cat) => {
          const items = list.filter((v) => v.category === cat);
          return (
            <Group status={status} onDrill={drill} key={cat} title={cat} refs={items.map((v) => ({ ref: v.id, kind: "vocab" }))}>
              <ul className="alist">
                {items.map((v) => (
                  <li key={v.id}>
                    <button className={`arow ${status(v.id)}`} onClick={() => open(v.id, "vocab")}>
                      <i className="dot" />
                      <span className="jp w">{v.word}</span>
                      {v.reading !== v.word && <span className="jp r">{v.reading}</span>}
                      <span className="m">{v.meaning}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Group>
          );
        });
      }
      case "kanji": {
        const list = cur!.kanji.filter((k) => pass(k.id) && matches(k.char, k.meaning, k.readings));
        const phases = [...new Set(list.map((k) => k.phase))];
        return phases.map((ph) => {
          const items = list.filter((k) => k.phase === ph);
          return (
            <Group status={status} onDrill={drill} key={ph} title={`Kanji, fase ${ph}`} refs={items.map((k) => ({ ref: k.id, kind: "kanji" }))}>
              <div className="kgrid kanji">
                {items.map((k) => (
                  <button key={k.id} className={`kcell ${status(k.id)}`} onClick={() => open(k.id, "kanji")} aria-label={`${k.char}, ${k.meaning}`}>
                    <span className="jp">{k.char}</span>
                    <small>{k.meaning}</small>
                  </button>
                ))}
              </div>
            </Group>
          );
        });
      }
      case "grammar": {
        const list = cur!.grammar.filter((g) => pass(g.id) && matches(g.pattern, g.meaning, g.example));
        const phases = [...new Set(list.map((g) => g.phase))];
        return phases.map((ph) => {
          const items = list.filter((g) => g.phase === ph);
          return (
            <Group status={status} onDrill={drill} key={ph} title={`Gramática, fase ${ph}`} refs={items.map((g) => ({ ref: g.id, kind: "grammar" }))}>
              <ul className="alist">
                {items.map((g) => (
                  <li key={g.id}>
                    <button className={`arow stacked ${status(g.id)}`} onClick={() => open(g.id, "grammar")}>
                      <i className="dot" />
                      <span className="jp w">{g.pattern}</span>
                      <span className="m">{g.meaning}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Group>
          );
        });
      }
      case "phrase": {
        const list = cur!.phrases.filter((p) => pass(p.id) && matches(p.jp, p.kana, p.es));
        const cats = [...new Set(list.map((p) => p.category))];
        return cats.map((cat) => {
          const items = list.filter((p) => p.category === cat);
          return (
            <Group status={status} onDrill={drill} key={cat} title={cat} refs={items.map((p) => ({ ref: p.id, kind: "phrase" }))}>
              <ul className="alist">
                {items.map((p) => (
                  <li key={p.id}>
                    <button className={`arow stacked ${status(p.id)}`} onClick={() => open(p.id, "phrase")}>
                      <i className="dot" />
                      <span className="jp w">{p.jp}</span>
                      <span className="m">{p.es}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Group>
          );
        });
      }
      case "mined": {
        const list = mined.filter((m) => pass(m.id) && matches(m.word, m.reading, m.meaning));
        if (!list.length)
          return (
            <p className="muted center" style={{ padding: "24px 8px" }}>
              Aquí aparecen las palabras que guardas con «＋ Tarjeta» en Escenas y Lectura.
            </p>
          );
        const sources = [...new Set(list.map((m) => m.source.split(" · ")[0]))];
        return sources.map((src) => {
          const items = list.filter((m) => m.source.split(" · ")[0] === src);
          return (
            <Group status={status} onDrill={drill} key={src} title={src} refs={items.map((m) => ({ ref: m.id, kind: "mined" }))}>
              <ul className="alist">
                {items.map((m) => (
                  <li key={m.id}>
                    <button className={`arow ${status(m.id)}`} onClick={() => open(m.id, "mined")}>
                      <i className="dot" />
                      <span className="jp w">{m.word}</span>
                      {m.reading !== m.word && <span className="jp r">{m.reading}</span>}
                      <span className="m">{m.meaning}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Group>
          );
        });
      }
    }
  }

  const dc = detail ? byRef.get(detail.ref) : undefined;
  const dStatus = detail ? status(detail.ref) : "new";

  return (
    <>
      <header className="topbar" data-k="帳">
        <h1>
          Álbum
          <small>
            Tienes {have} de {all.length} del temario{mined.length ? ` y ${mined.length} de escenas` : ""}
          </small>
        </h1>
      </header>
      <main className="main">
        <div className="album-tabs" role="tablist">
          {SECTIONS.map((s) => (
            <button key={s.id} role="tab" aria-selected={section === s.id} className={`chip ${section === s.id ? "on" : ""}`} onClick={() => setSection(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="album-tools">
          <input className="field" type="search" placeholder="Buscar en japonés, romaji o español" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="seg">
            {FILTERS.map((f) => (
              <button key={f.id} className={`chip ${filter === f.id ? "on" : ""}`} onClick={() => setFilter(f.id)}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="legend small muted">
            <span><i className="dot new" /> Por aprender</span>
            <span><i className="dot learning" /> Aprendiendo</span>
            <span><i className="dot mature" /> Dominada</span>
          </div>
        </div>
        {body()}
      </main>

      {detail && (
        <Sheet onClose={() => setDetail(null)}>
          <div className="face" style={{ padding: 0 }}>
            {detail.content ? (
              <ItemFace c={detail.content} />
            ) : detail.mined ? (
              <>
                <div className="word">{detail.mined.word}</div>
                <div className="reading">{detail.mined.reading}</div>
                <div>{detail.mined.meaning}</div>
                <div className="jp muted" style={{ marginTop: 6 }}>{detail.mined.sentence}</div>
                <div className="muted small">{detail.mined.source}</div>
              </>
            ) : null}
          </div>
          <p className="center small" style={{ margin: "12px 0" }}>
            <span className={`status-pill ${dStatus}`}>{STATUS_TEXT[dStatus]}</span>
            {dc && dc.fsrs.reps > 0 && (
              <span className="muted">
                {" "}
                {dc.fsrs.due <= Date.now() ? "Toca repasarla ya." : `Próximo repaso en ${humanInterval(dc.fsrs.due - Date.now())}.`}
              </span>
            )}
          </p>
          <div className="row">
            {detail.content && (
              <button className="btn" style={{ flex: 1 }} onClick={() => void sayItem(detail.content!, rate)}>
                🔊
              </button>
            )}
            {detail.kind === "kana" && (
              <button
                className="btn"
                style={{ flex: 1 }}
                onClick={() => {
                  const d = detail;
                  setDetail(null);
                  nav.open({ kind: "write", refs: [d.ref] });
                }}
              >
                Escribir
              </button>
            )}
            <button
              className="btn primary"
              style={{ flex: 1 }}
              onClick={() => {
                const d = detail;
                setDetail(null);
                drill([{ ref: d.ref, kind: d.kind }], "Práctica");
              }}
            >
              Practicar
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
