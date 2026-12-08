import { useCallback, useEffect, useMemo, useState } from "react";
import { useStudy } from "./data";
import type { Nav, Overlay, Tab } from "./nav";
import { Toaster } from "./ui";
import { dueCards } from "./lib/srs";
import { startTracking } from "./lib/stats";
import { syncQuietly } from "./lib/sync";
import { db } from "./lib/db";
import { prefetchOffline } from "./lib/content";
import { requestPersistence } from "./lib/videos";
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
  const [overlay, setOverlay] = useState<Overlay>(null);

  // Android back button closes overlays instead of leaving the app.
  useEffect(() => {
    const onPop = () => setOverlay(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const nav: Nav = useMemo(
    () => ({
      tab,
      overlay,
      go: (t) => {
        setTab(t);
        if (overlay) history.back();
      },
      open: (o) => {
        history.pushState({ overlay: o.kind }, "");
        setOverlay(o);
      },
      close: () => {
        if (history.state?.overlay) history.back();
        else setOverlay(null);
      },
    }),
    [tab, overlay],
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
      const done = await db.kv.get("offlineReady");
      if (!done && navigator.onLine) {
        await prefetchOffline();
        await db.kv.put({ key: "offlineReady", value: Date.now() });
      }
    })();
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onHide);
      clearInterval(every);
    };
  }, []);

  const due = useMemo(() => dueCards(data.cards).length, [data.cards]);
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

  let body;
  if (overlay?.kind === "session") body = <Session mode={overlay.mode} onClose={close} />;
  else if (overlay?.kind === "player") body = <Player id={overlay.id} onClose={close} />;
  else if (overlay?.kind === "story") body = <StoryView id={overlay.id} onClose={close} />;
  else if (overlay?.kind === "settings") body = <SettingsView onClose={close} />;
  else if (overlay?.kind === "drill") body = <Drill refs={overlay.refs} title={overlay.title} onClose={close} />;
  else if (tab === "today") body = <Today nav={nav} />;
  else if (tab === "scenes") body = <Scenes nav={nav} />;
  else if (tab === "cards") body = <Cards nav={nav} />;
  else if (tab === "album") body = <Album nav={nav} />;
  else if (tab === "reading") body = <Reading nav={nav} />;
  else body = <Progress />;

  const fullscreen = overlay?.kind === "session" || overlay?.kind === "drill" || overlay?.kind === "player" || overlay?.kind === "story";

  return (
    <div className="app">
      {body}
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
    </div>
  );
}
