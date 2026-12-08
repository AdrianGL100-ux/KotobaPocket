import { useEffect, useState, type ReactNode } from "react";

export function toast(msg: string) {
  window.dispatchEvent(new CustomEvent("kp-toast", { detail: msg }));
}

export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: number | undefined;
    const on = (e: Event) => {
      setMsg((e as CustomEvent<string>).detail);
      clearTimeout(t);
      t = window.setTimeout(() => setMsg(null), 2600);
    };
    window.addEventListener("kp-toast", on);
    return () => window.removeEventListener("kp-toast", on);
  }, []);
  return msg ? (
    <div className="toast" key={msg}>
      {msg}
    </div>
  ) : null;
}

export function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog">
        <div className="grip" />
        {children}
      </div>
    </>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="progress">
      <div style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} />
    </div>
  );
}

/** Text that rises letter by letter when it appears (see lib/motion). */
export function Split({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={`split ${className}`} aria-label={text}>
      {[...text].map((c, i) => (
        <span key={i} className="char-mask" aria-hidden="true">
          <span className="char">{c}</span>
        </span>
      ))}
    </span>
  );
}

export function Empty({ big, children }: { big: string; children: ReactNode }) {
  return (
    <div className="empty">
      <div className="big">
        <Split text={big} />
      </div>
      {children}
    </div>
  );
}
