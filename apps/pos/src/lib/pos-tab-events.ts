/** Client-side tab switch event shared by the sidebar (PosChrome) and the tabs (PosWorkspace). */
export const POS_TAB_EVENT = "nalara-pos-switch-tab";

export function switchPosTab(key: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(POS_TAB_EVENT, { detail: key }));
  }
}
