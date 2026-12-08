import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { db, getSettings } from "./lib/db";
import { contentIndex, loadCurriculum, type ContentItem } from "./lib/content";
import { buildSyllabus, type SyllabusEntry } from "./lib/srs";
import { ignoredSet, knownSet } from "./lib/knowledge";
import { daySummaries, type DaySummary } from "./lib/stats";
import type { Curriculum, MinedCard, Settings, SrsCard, WordMark } from "./lib/types";

export interface StudyData {
  ready: boolean;
  error: string | null;
  cur: Curriculum | null;
  index: Map<string, ContentItem>;
  syllabus: SyllabusEntry[];
  cards: SrsCard[];
  mined: MinedCard[];
  words: WordMark[];
  days: Map<string, DaySummary>;
  known: Set<string>;
  ignored: Set<string>;
  settings: Settings | null;
  reload: () => Promise<void>;
}

const Ctx = createContext<StudyData | null>(null);

export function StudyProvider({ children }: { children: ReactNode }) {
  const [cur, setCur] = useState<Curriculum | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cards, setCards] = useState<SrsCard[]>([]);
  const [mined, setMined] = useState<MinedCard[]>([]);
  const [words, setWords] = useState<WordMark[]>([]);
  const [days, setDays] = useState<Map<string, DaySummary>>(new Map());
  const [settings, setSettings] = useState<Settings | null>(null);
  const [ready, setReady] = useState(false);

  const reload = useCallback(async () => {
    const [c, m, w, d, s] = await Promise.all([
      db.cards.toArray(),
      db.mined.toArray(),
      db.words.toArray(),
      daySummaries(),
      getSettings(),
    ]);
    setCards(c);
    setMined(m.filter((x) => !x.deleted));
    setWords(w);
    setDays(d);
    setSettings(s);
    setReady(true);
  }, []);

  useEffect(() => {
    loadCurriculum().then(setCur, (e) => setError(`No se pudo cargar el temario: ${e.message}`));
    void reload();
    let t: number | undefined;
    const onData = () => {
      clearTimeout(t);
      t = window.setTimeout(() => void reload(), 150);
    };
    const onSettings = (e: Event) => setSettings((e as CustomEvent<Settings>).detail);
    window.addEventListener("kp-data", onData);
    window.addEventListener("kp-settings", onSettings);
    return () => {
      window.removeEventListener("kp-data", onData);
      window.removeEventListener("kp-settings", onSettings);
    };
  }, [reload]);

  const index = useMemo(() => (cur ? contentIndex(cur) : new Map<string, ContentItem>()), [cur]);
  const syllabus = useMemo(() => (cur ? buildSyllabus(cur) : []), [cur]);
  const known = useMemo(() => knownSet(cur, cards, mined, words), [cur, cards, mined, words]);
  const ignored = useMemo(() => ignoredSet(words), [words]);

  const value: StudyData = {
    ready: ready && !!cur,
    error,
    cur,
    index,
    syllabus,
    cards,
    mined,
    words,
    days,
    known,
    ignored,
    settings,
    reload,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStudy(): StudyData {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStudy outside provider");
  return v;
}
