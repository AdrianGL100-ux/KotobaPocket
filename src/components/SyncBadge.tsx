import { useState } from "react";
import { useStudy } from "../data";
import { syncNow } from "../lib/sync";
import { toast } from "../ui";

/** Cloud icon in the top bar: tap to sync now. */
export default function SyncBadge() {
  const { settings } = useStudy();
  const [busy, setBusy] = useState(false);
  if (!settings?.sync) return null;
  const ago = settings.lastSyncAt ? Math.round((Date.now() - settings.lastSyncAt) / 60000) : null;
  return (
    <button
      className="iconbtn"
      aria-label="Sincronizar"
      title={ago == null ? "Sin sincronizar" : `Sincronizado hace ${ago} min`}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await syncNow();
          toast(r.pulled ? `Sincronizado: ${r.pulled} cambios recibidos` : "Sincronizado");
        } catch (e) {
          toast(`No se pudo sincronizar: ${(e as Error).message}`);
        } finally {
          setBusy(false);
        }
      }}
    >
      <span style={{ opacity: busy ? 0.4 : 1 }}>{ago != null && ago < 30 ? "☁" : "⛅"}</span>
    </button>
  );
}
