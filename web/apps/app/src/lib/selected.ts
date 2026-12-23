// The instance Home's Play button starts, remembered on this computer only.
const KEY = "swoop.selected-instance";

export function loadSelected(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveSelected(name: string) {
  try {
    localStorage.setItem(KEY, name);
  } catch {}
}
