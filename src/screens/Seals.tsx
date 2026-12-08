import { useEffect, useState } from "react";
import { useStudy } from "../data";
import { evaluate, loadAchContext, type AchState } from "../lib/achievements";
import Hanko from "../components/Hanko";
import { ProgressBar } from "../ui";

/** The seal collection: every achievement, stamped when you get it. */
export default function Seals({ onClose }: { onClose: () => void }) {
  const { cur, cards, mined, days } = useStudy();
  const [states, setStates] = useState<AchState[] | null>(null);

  useEffect(() => {
    if (!cur) return;
    void loadAchContext({ cur, cards, mined, days: [...days.values()] }).then((ctx) => setStates(evaluate(ctx)));
  }, [cur, cards, mined, days]);

  const got = states?.filter((s) => s.done).length ?? 0;
  return (
    <>
      <header className="topbar" data-k="印">
        <button className="iconbtn" onClick={onClose} aria-label="Volver">←</button>
        <h1>
          Sellos
          <small>
            {got} de {states?.length ?? 0} conseguidos
          </small>
        </h1>
      </header>
      <main className="main">
        <div className="seals">
          {states?.map((s) => (
            <div key={s.a.id} className={`seal ${s.done ? "got" : ""}`}>
              <Hanko text={s.a.kanji} stamped={s.done} animate={s.done} size={58} label={s.done ? `Sello ${s.a.title}` : undefined} />
              <b>{s.a.title}</b>
              <span className="muted small">{s.a.desc}</span>
              {!s.done && (
                <>
                  <ProgressBar value={s.goal ? s.cur / s.goal : 0} />
                  <span className="muted small">
                    {s.cur}/{s.goal}
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
