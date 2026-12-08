import type { DrillRef } from "./screens/Drill";

export type Tab = "today" | "scenes" | "cards" | "album" | "reading" | "progress";
export type Overlay =
  | { kind: "session"; mode: "full" | "learn" | "review" }
  | { kind: "player"; id: string }
  | { kind: "story"; id: string }
  | { kind: "settings" }
  | { kind: "drill"; refs: DrillRef[]; title: string }
  | { kind: "bus"; id: string }
  | { kind: "write"; refs: string[] }
  | { kind: "games" }
  | { kind: "seals" }
  | null;

export interface Nav {
  tab: Tab;
  overlay: Overlay;
  go: (tab: Tab) => void;
  open: (o: Exclude<Overlay, null>) => void;
  close: () => void;
}
