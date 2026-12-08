import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStudy } from "./data";
import type { Nav, Overlay, Tab } from "./nav";
import { Toaster, toast } from "./ui";
import { dueCards } from "./lib/srs";
import { startTracking } from "./lib/stats";
import { syncQuietly } from "./lib/sync";
import { db } from "./lib/db";
import { prefetchOffline } from "./lib/content";
import { requestPersistence } from "./lib/videos";
import { holdMotion, motionLevel, playIntro, startMotion } from "./lib/motion";
import { getAppearance } from "./lib/appearance";
import Today from "./screens/Today";
import Session from "./screens/Session";
import Scenes from "./screens/Scenes";
import Player from "./screens/Player";
import Cards from "./screens/Cards";
import Reading from "./screens/Reading";
import StoryView from "./screens/Story";
import Progress from "./screens/Progress";
import SettingsView from "./screens/Settings";
import Album from "./screens/Album";
import Drill from "./screens/Drill";
import Bus from "./screens/Bus";
import Write from "./screens/Write";
import Games from "./screens/Games";
import Seals from "./screens/Seals";
import { evaluate, loadAchContext, newlyUnlocked } from "./lib/achievements";

const TABS: { id: Tab; ico: string; label: string }[] = [
  { id: "today", ico: "今", label: "Hoy" },
  { id: "scenes", ico: "映", label: "Escenas" },
  { id: "cards", ico: "札", label: "Tarjetas" },
  { id: "album", ico: "帳", label: "Álbum" },
  { id: "reading", ico: "読", label: "Lectura" },
  { id: "progress", ico: "進", label: "Progreso" },
];

export default function App() {
  const data = useStudy();
  const [tab, setTab] = useState<Tab>("today");
  // Overlays stack (player -> practice -> back to the player). Each one is a
  // history entry, so the Android back button closes the top one.
  const [stack, setStack] = useState<Exclude<Overlay, null>[]>([]);
  const overlay: Overlay = stack[stack.length - 1] ?? null;

  // ---- Motion (lib/motion): watches the DOM and animates what appears ----
  const appRef = useRef<HTMLDivElement>(null);
  const prevDepth = useRef(0);
  useEffect(() => {
    prevDepth.current = stack.length;
  }, [stack.length]);
  const [intro, setIntro] = useState(() => motionLevel() === "full" && !sessionStorage.getItem("kp-intro"));
  const endIntro = useCallback(() => {
    sessionStorage.setItem("kp-intro", "1");
    setIntro(false);
  }, []);
  const [motionKey, setMotionKey] = useState(0);
  useEffect(() => {
    const on = () => setMotionKey((k) => k + 1);
    window.addEventListener("kp-appearance", on);
    return () => window.removeEventListener("kp-appearance", on);
  }, []);
  const ready = data.ready;
  useEffect(() => {
    if (!ready || !appRef.current) return;
    if (intro) holdMotion(1900);
    return startMotion(appRef.current);
  }, [ready, motionKey]);

  useEffect(() => {
    const onPop = () => {
      const depth = Number(history.state?.depth ?? 0);
      setStack((s) => s.slice(0, depth));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const nav: Nav = useMemo(
    () => ({
      tab,
      overlay,
      go: (t) => {
        setTab(t);
        if (stack.length) history.go(-stack.length);
      },
      open: (o) => {
        history.pushState({ overlay: o.kind, depth: stack.length + 1 }, "");
        setStack([...stack, o]);
      },
      close: () => {
        if (history.state?.depth) history.back();
        else setStack((s) => s.slice(0, -1));
      },
    }),
    [tab, overlay, stack],
  );

  // Background jobs: active-time tracking, sync, offline download.
  useEffect(() => {
    startTracking();
    void requestPersistence();
    void syncQuietly();
    const onOnline = () => void syncQuietly();
    const onHide = () => document.visibilityState === "hidden" && void syncQuietly();
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onHide);
    const every = window.setInterval(() => void syncQuietly(), 5 * 60000);
    (async () => {
      // Bump the key when new offline files are added (v2: stroke order).
      const done = await db.kv.get("offlineReady:v2");
      if (!done && navigator.onLine) {
        await prefetchOffline();
        await db.kv.put({ key: "offlineReady:v2", value: Date.now() });
      }
    })();
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onHide);
      clearInterval(every);
    };
  }, []);

  const due = useMemo(() => dueCards(data.cards).length, [data.cards]);

  // New seals: a toast when one is unlocked. The first run marks the old ones silently.
  useEffect(() => {
    if (!data.ready || !data.cur) return;
    const cur = data.cur;
    const t = setTimeout(async () => {
      const first = !(await db.kv.get("ach-seen"));
      const ctx = await loadAchContext({ cur, cards: data.cards, mined: data.mined, days: [...data.days.values()] });
      const fresh = await newlyUnlocked(evaluate(ctx));
      if (!first) for (const s of fresh) toast(`Nuevo sello ${s.a.kanji}: ${s.a.title}`);
    }, 1500);
    return () => clearTimeout(t);
  }, [data.ready, data.cur, data.cards, data.mined, data.days]);
  // New screen starts at the top.
  useEffect(() => {
    document.querySelector(".main")?.scrollTo(0, 0);
  }, [tab, overlay]);
  const close = useCallback(() => nav.close(), [nav]);

  if (data.error) {
    return (
      <div className="app">
        <div className="main">
          <div className="card error">{data.error}</div>
          <button className="btn" onClick={() => location.reload()}>
            Reintentar
          </button>
        </div>
      </div>
    );
  }
  if (!data.ready) {
    return (
      <div className="app">
        <div className="empty" style={{ marginTop: "30vh" }}>
          <div className="big">言葉</div>
          Cargando…
        </div>
      </div>
    );
  }

  const screenKey = overlay ? `${overlay.kind}:${stack.length}` : `tab:${tab}`;
  // Direction of the screen change for the slide: deeper, back, or another tab.
  const dir = stack.length > prevDepth.current ? "push" : stack.length < prevDepth.current ? "pop" : "tab";

  let body;
  if (overlay?.kind === "session") body = <Session mode={overlay.mode} onClose={close} />;
  else if (overlay?.kind === "player") body = <Player id={overlay.id} nav={nav} onClose={close} />;
  else if (overlay?.kind === "story") body = <StoryView id={overlay.id} onClose={close} />;
  else if (overlay?.kind === "settings") body = <SettingsView onClose={close} />;
  else if (overlay?.kind === "bus") body = <Bus id={overlay.id} onClose={close} />;
  else if (overlay?.kind === "write") body = <Write refs={overlay.refs} onClose={close} />;
  else if (overlay?.kind === "games") body = <Games onClose={close} />;
  else if (overlay?.kind === "seals") body = <Seals onClose={close} />;
  else if (overlay?.kind === "drill") body = <Drill refs={overlay.refs} title={overlay.title} onClose={close} />;
  else if (tab === "today") body = <Today nav={nav} />;
  else if (tab === "scenes") body = <Scenes nav={nav} />;
  else if (tab === "cards") body = <Cards nav={nav} />;
  else if (tab === "album") body = <Album nav={nav} />;
  else if (tab === "reading") body = <Reading nav={nav} />;
  else body = <Progress />;

  const fullscreen =
    overlay?.kind === "session" ||
    overlay?.kind === "drill" ||
    overlay?.kind === "bus" ||
    overlay?.kind === "write" ||
    overlay?.kind === "games" || overlay?.kind === "player" || overlay?.kind === "story";

  return (
    <div className="app" ref={appRef}>
      <div className="screen" key={screenKey} data-dir={dir}>
        {body}
      </div>
      {!fullscreen && (
        <nav className="tabbar">
          <div className="tabbar-inner">
            {TABS.map((t) => (
              <button key={t.id} className={`tab ${tab === t.id && !overlay ? "on" : ""}`} onClick={() => nav.go(t.id)}>
                <span className="ico">{t.ico}</span>
                {t.label}
                {t.id === "cards" && due > 0 && <span className="badge">{due > 99 ? "99+" : due}</span>}
              </button>
            ))}
          </div>
        </nav>
      )}
      <Toaster />
      {intro && <Intro onDone={endIntro} />}
    </div>
  );
}

/** Launch curtain (once per launch, skipped with "Animaciones: Ninguna/Suaves"). */
function Intro({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? playIntro(ref.current, onDone) : undefined), [onDone]);
  const hanko = getAppearance().hanko;
  return (
    <div className="intro" ref={ref} aria-hidden="true">
      <div className="intro-inner">
        <div className="intro-title jp">
          {[..."言葉"].map((c, i) => (
            <span key={i} className="char-mask">
              <span className="char">{c}</span>
            </span>
          ))}
        </div>
        <div className="intro-sub">
          KotobaPocket <span className="intro-hanko jp">{hanko}</span>
        </div>
      </div>
    </div>
  );
}
