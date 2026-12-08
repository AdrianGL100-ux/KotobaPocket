import { useState } from "react";
import { useStudy } from "../data";
import { db, emitChange, saveSettings } from "../lib/db";
import { linkCode, newSyncKey, parseLinkCode, syncNow } from "../lib/sync";
import { hasJapaneseVoice, speak } from "../lib/media";
import { prefetchOffline } from "../lib/content";
import type { SyncConfig } from "../lib/types";
import { ProgressBar, toast } from "../ui";
import { THEMES, cleanHanko, saveAppearance, type JpFont, type JpScale } from "../lib/appearance";
import Hanko, { useAppearance } from "../components/Hanko";

function AppearanceCard() {
  const a = useAppearance();
  const [hanko, setHanko] = useState(a.hanko);
  const [name, setName] = useState(a.name);
  const fonts: { id: JpFont; label: string }[] = [
    { id: "gothic", label: "ゴシック Gótica" },
    { id: "mincho", label: "明朝 Mincho" },
  ];
  const scales: { id: JpScale; label: string }[] = [
    { id: "s", label: "Pequeño" },
    { id: "m", label: "Normal" },
    { id: "l", label: "Grande" },
  ];
  return (
    <section className="card">
      <h3>Apariencia</h3>
      <div className="themes" role="radiogroup" aria-label="Tema">
        {THEMES.map((t) => (
          <button
            key={t.id}
            data-theme={t.id}
            role="radio"
            aria-checked={a.theme === t.id}
            className={`theme-opt ${a.theme === t.id ? "sel" : ""}`}
            onClick={() => saveAppearance({ theme: t.id })}
          >
            <div className="pv">
              <span className="k">{t.kanji}</span>
              <span className="a" />
              <span className="c" />
            </div>
            <div className="nm">
              <b>{t.name}</b>
              <span>{t.hint}</span>
            </div>
          </button>
        ))}
      </div>

      <label className="lbl">Letra japonesa</label>
      <div className="seg">
        {fonts.map((f) => (
          <button key={f.id} className={`chip ${a.jpFont === f.id ? "on" : ""}`} onClick={() => saveAppearance({ jpFont: f.id })}>
            <span className="jp">{f.label}</span>
          </button>
        ))}
      </div>
      <label className="lbl">Tamaño del japonés</label>
      <div className="seg">
        {scales.map((f) => (
          <button key={f.id} className={`chip ${a.jpScale === f.id ? "on" : ""}`} onClick={() => saveAppearance({ jpScale: f.id })}>
            {f.label}
          </button>
        ))}
      </div>
      <label className="lbl">Animaciones</label>
      <div className="seg">
        {(
          [
            ["full", "Completas"],
            ["soft", "Suaves"],
            ["off", "Ninguna"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={`chip ${a.motion === id ? "on" : ""}`} onClick={() => saveAppearance({ motion: id })}>
            {label}
          </button>
        ))}
      </div>
      <label className="lbl">Fondo con motivo japonés</label>
      <div className="seg">
        <button className={`chip ${a.pattern === "on" ? "on" : ""}`} onClick={() => saveAppearance({ pattern: "on" })}>Con motivo</button>
        <button className={`chip ${a.pattern === "off" ? "on" : ""}`} onClick={() => saveAppearance({ pattern: "off" })}>Liso</button>
      </div>

      <label className="lbl">Tu nombre en el saludo (mejor en katakana)</label>
      <input
        className="field jp"
        value={name}
        maxLength={16}
        placeholder="タロウ"
        onChange={(e) => setName(e.target.value)}
        onBlur={() => saveAppearance({ name: name.trim() })}
      />
      <label className="lbl">Tu sello (hasta 3 caracteres)</label>
      <div className="hanko-edit">
        <Hanko text={cleanHanko(hanko)} size={64} />
        <input
          className="field jp"
          value={hanko}
          maxLength={6}
          placeholder="学"
          onChange={(e) => setHanko(e.target.value)}
          onBlur={() => {
            const v = cleanHanko(hanko);
            setHanko(v);
            saveAppearance({ hanko: v });
          }}
        />
      </div>
      <p className="muted small" style={{ marginBottom: 0 }}>Se estampa al terminar cada sesión de repaso.</p>
    </section>
  );
}

export default function SettingsView({ onClose }: { onClose: () => void }) {
  const { settings } = useStudy();
  const [url, setUrl] = useState(settings?.sync?.url ?? "");
  const [anon, setAnon] = useState(settings?.sync?.anonKey ?? "");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [dl, setDl] = useState<number | null>(null);
  if (!settings) return null;
  const cfg = settings.sync;

  async function connect(c: SyncConfig) {
    setBusy(true);
    try {
      await saveSettings({ sync: c, lastSyncRev: null });
      const r = await syncNow();
      toast(`Conectado. ${r.pulled} cambios recibidos.`);
    } catch (e) {
      toast(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar" data-k="設">
        <button className="iconbtn" onClick={onClose} aria-label="Volver">←</button>
        <h1>Ajustes</h1>
      </header>
      <main className="main">
        <AppearanceCard />
        <section className="card">
          <h3>Estudio</h3>
          <label className="lbl">Nuevos al día: {settings.newPerDay}</label>
          <input type="range" min={0} max={30} value={settings.newPerDay} style={{ width: "100%" }} onChange={(e) => void saveSettings({ newPerDay: Number(e.target.value) })} />
          <label className="lbl">Objetivo diario: {settings.goalMinutes} min</label>
          <input type="range" min={5} max={90} step={5} value={settings.goalMinutes} style={{ width: "100%" }} onChange={(e) => void saveSettings({ goalMinutes: Number(e.target.value) })} />
          <label className="lbl">Velocidad de la voz: {settings.speechRate.toFixed(2)}</label>
          <input type="range" min={0.5} max={1.2} step={0.05} value={settings.speechRate} style={{ width: "100%" }} onChange={(e) => void saveSettings({ speechRate: Number(e.target.value) })} />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn sm" onClick={() => void speak("こんにちは、ことばポケットです。", settings.speechRate)}>🔊 Probar voz</button>
            {!hasJapaneseVoice() && <span className="muted small">No hay voz japonesa: instálala en Ajustes de Android → Texto a voz.</span>}
          </div>
        </section>

        <section className="card">
          <h3>Sincronización en la nube</h3>
          {cfg ? (
            <>
              <p className="small muted">
                Conectado a {new URL(cfg.url).host}. Última vez: {settings.lastSyncAt ? new Date(settings.lastSyncAt).toLocaleString("es-ES") : "nunca"}.
              </p>
              <button className="btn primary block" disabled={busy} onClick={() => void connect(cfg)}>Sincronizar ahora</button>
              <label className="lbl">Código de enlace (para otro móvil u Opus OS)</label>
              <textarea className="field" readOnly rows={3} value={linkCode(cfg)} onFocus={(e) => e.currentTarget.select()} />
              <button
                className="btn sm"
                style={{ marginTop: 6 }}
                onClick={async () => {
                  await navigator.clipboard.writeText(linkCode(cfg));
                  toast("Código copiado. Guárdalo como una contraseña.");
                }}
              >
                Copiar código
              </button>
              <button
                className="btn ghost block"
                style={{ marginTop: 10 }}
                onClick={async () => {
                  if (window.confirm("¿Desconectar? Tus datos se quedan en el móvil y en la nube.")) await saveSettings({ sync: null });
                }}
              >
                Desconectar
              </button>
            </>
          ) : (
            <>
              <p className="small muted">
                Crea un proyecto gratis en supabase.com, ejecuta el SQL de <code>supabase/schema.sql</code> y pega aquí la URL y la clave pública: «Publishable key» (sb_publishable_…) o la antigua «anon public» (Project Settings → API Keys).
              </p>
              <label className="lbl">URL del proyecto</label>
              <input className="field" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" autoCapitalize="off" />
              <label className="lbl">Clave pública (publishable o anon)</label>
              <input className="field" value={anon} onChange={(e) => setAnon(e.target.value)} placeholder="sb_publishable_… o eyJ…" autoCapitalize="off" />
              <button
                className="btn primary block"
                style={{ marginTop: 10 }}
                disabled={busy || !/^https:\/\/.+/.test(url) || anon.length < 20}
                onClick={() => void connect({ url: url.trim(), anonKey: anon.trim(), syncKey: newSyncKey() })}
              >
                Crear sincronización nueva
              </button>
              <label className="lbl">…o pega un código de enlace de otro dispositivo</label>
              <textarea className="field" rows={3} value={code} onChange={(e) => setCode(e.target.value)} placeholder="kp1.…" />
              <button
                className="btn block"
                style={{ marginTop: 6 }}
                disabled={busy || !parseLinkCode(code)}
                onClick={() => {
                  const c = parseLinkCode(code);
                  if (c) void connect(c);
                }}
              >
                Enlazar
              </button>
            </>
          )}
          <p className="small muted" style={{ marginBottom: 0 }}>
            Solo se sube el progreso (tarjetas, palabras y minutos). Los vídeos, capturas y audios se quedan en el móvil.
          </p>
        </section>

        <section className="card">
          <h3>Sin conexión</h3>
          <p className="small muted">Descarga diccionarios, historias y audios para usar la app sin internet (unos 25 MB).</p>
          {dl != null && <ProgressBar value={dl} />}
          <button
            className="btn block"
            style={{ marginTop: 8 }}
            disabled={dl != null}
            onClick={async () => {
              setDl(0);
              await prefetchOffline((d, t) => setDl(d / t));
              await db.kv.put({ key: "offlineReady:v2", value: Date.now() });
              setDl(null);
              toast("Listo para usar sin conexión");
            }}
          >
            Descargar todo
          </button>
        </section>

        <section className="card">
          <h3>Copia de seguridad</h3>
          <div className="grid2">
            <button className="btn" onClick={() => void exportBackup()}>Exportar</button>
            <label className="btn">
              Importar
              <input type="file" accept="application/json" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && void importBackup(e.target.files[0])} />
            </label>
          </div>
        </section>

        <section className="card small muted">
          <b style={{ color: "var(--text)" }}>Créditos</b>
          <p style={{ margin: "6px 0" }}>Diccionario JMdict © EDRDG, licencia CC BY-SA 4.0. Analizador kuromoji.js (Apache-2.0). Repasos con FSRS (ts-fsrs, MIT). Temario y audios del entrenador de Opus OS.</p>
          <p style={{ margin: 0 }}>Dispositivo: {settings.deviceId}</p>
        </section>
      </main>
    </>
  );
}

async function exportBackup() {
  const data = {
    app: "kotobapocket",
    exportedAt: new Date().toISOString(),
    cards: await db.cards.toArray(),
    mined: await db.mined.toArray(),
    words: await db.words.toArray(),
    days: await db.days.toArray(),
  };
  const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `kotobapocket-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function importBackup(file: File) {
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== "kotobapocket") throw new Error("No es una copia de KotobaPocket");
    // Merge: keep whichever record is newer.
    const put = async <T extends { updatedAt: number }>(table: { get: (k: string) => Promise<T | undefined>; put: (v: T) => Promise<unknown> }, rows: T[], key: (r: T) => string) => {
      for (const r of rows ?? []) {
        const cur = await table.get(key(r));
        if (!cur || cur.updatedAt < r.updatedAt) await table.put(r);
      }
    };
    await put(db.cards, d.cards, (r) => r.id);
    await put(db.mined, d.mined, (r) => r.id);
    await put(db.words, d.words, (r) => r.lemma);
    await put(db.days, d.days, (r) => r.key);
    emitChange();
    toast("Copia importada");
  } catch (e) {
    toast(`No se pudo importar: ${(e as Error).message}`);
  }
}
