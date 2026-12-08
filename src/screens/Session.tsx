import { useMemo, useState } from "react";
import { useStudy } from "../data";
import { nextNew, type SyllabusEntry } from "../lib/srs";
import { madridDate } from "../lib/dates";
import Learn from "./Learn";
import Review from "./Review";
import { Empty } from "../ui";

/** A study session: first today's new items (if any), then every due review. */
export default function Session({ mode, onClose }: { mode: "full" | "learn" | "review"; onClose: () => void }) {
  const { cards, syllabus, days, settings } = useStudy();
  const d = days.get(madridDate());
  const batch: SyllabusEntry[] = useMemo(() => {
    if (mode === "review") return [];
    const existing = new Set(cards.map((c) => c.ref));
    const left = Math.max(0, (settings?.newPerDay ?? 10) - (d?.newItems ?? 0));
    return nextNew(syllabus, existing, Math.min(left, 10));
    // Snapshot at session start only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [phase, setPhase] = useState<"learn" | "review" | "done">(batch.length ? "learn" : mode === "learn" ? "done" : "review");

  if (phase === "learn") return <Learn batch={batch} onDone={() => setPhase(mode === "learn" ? "done" : "review")} onClose={onClose} />;
  if (phase === "review") return <Review onDone={onClose} onClose={onClose} />;
  return (
    <main className="main">
      <Empty big="お疲れ様！">
        <p>Sesión terminada. Buen trabajo.</p>
        <button className="btn primary" onClick={onClose}>
          Volver
        </button>
      </Empty>
    </main>
  );
}
