export type Tab = "today" | "scenes" | "cards" | "reading" | "progress";
export type Overlay =
  | { kind: "session"; mode: "full" | "learn" | "review" }
  | { kind: "player"; id: string }
  | { kind: "story"; id: string }
  | { kind: "settings" }
  | null;

export interface Nav {
  tab: Tab;
  overlay: Overlay;
  go: (tab: Tab) => void;
  open: (o: Exclude<Overlay, null>) => void;
  close: () => void;
}
