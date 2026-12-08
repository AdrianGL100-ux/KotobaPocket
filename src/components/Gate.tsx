import { useState, type ReactNode } from "react";
import { checkPassword, isUnlocked } from "../lib/gate";
import Hanko from "./Hanko";

export default function Gate({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(isUnlocked);
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);

  if (open) return <>{children}</>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pass) return;
    setBusy(true);
    const ok = await checkPassword(pass);
    setBusy(false);
    if (ok) setOpen(true);
    else {
      setWrong(true);
      setPass("");
    }
  }

  return (
    <div className="app">
      <main className="gate">
        <Hanko text="鍵" size={88} />
        <h1>KotobaPocket</h1>
        <p className="muted">Introduce la contraseña. Solo te la pedirá una vez en este dispositivo.</p>
        <form onSubmit={(e) => void submit(e)} className="stack">
          <input
            className="field"
            type="password"
            autoComplete="current-password"
            value={pass}
            autoFocus
            onChange={(e) => {
              setPass(e.target.value);
              setWrong(false);
            }}
            aria-label="Contraseña"
            aria-invalid={wrong}
          />
          {wrong && <p className="error small" role="alert">Contraseña incorrecta. Prueba otra vez.</p>}
          <button className="btn primary block" disabled={busy || !pass}>
            {busy ? "Comprobando…" : "Entrar"}
          </button>
        </form>
      </main>
    </div>
  );
}
