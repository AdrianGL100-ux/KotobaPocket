import { useEffect, useState } from "react";
import { getAppearance, type Appearance } from "../lib/appearance";

export function useAppearance(): Appearance {
  const [a, setA] = useState(getAppearance);
  useEffect(() => {
    const on = () => setA(getAppearance());
    window.addEventListener("kp-appearance", on);
    return () => window.removeEventListener("kp-appearance", on);
  }, []);
  return a;
}

/**
 * A red ink seal. `stamped` shows it inked (with a small press animation the
 * first time it appears); otherwise it is an empty dashed slot.
 */
export default function Hanko({
  text,
  stamped = true,
  size = 64,
  animate = false,
  label,
}: {
  text?: string;
  stamped?: boolean;
  size?: number;
  animate?: boolean;
  label?: string;
}) {
  const a = useAppearance();
  const chars = [...(text ?? a.hanko)];
  const vertical = chars.length > 1;
  return (
    <span
      className={`hanko ${stamped ? "inked" : "blank"} ${animate && stamped ? "press" : ""} ${vertical ? "v" : ""}`}
      style={{ width: size, height: size, fontSize: size * (chars.length > 2 ? 0.26 : chars.length > 1 ? 0.34 : 0.52) }}
      aria-label={label}
      role={label ? "img" : undefined}
    >
      <span className="hanko-txt">{chars.join("")}</span>
    </span>
  );
}
