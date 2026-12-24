import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useArrowKeys } from "./arrow-keys";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: ReturnType<typeof createRoot>;
function Viewer({ go }: { go: ((n: number) => void) | null }) {
  useArrowKeys(go);
  return null;
}
const show = (go: ((n: number) => void) | null) =>
  act(() => root.render(createElement(Viewer, { go })));
const press = (key: string, on: EventTarget = document.body) =>
  on.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

beforeEach(() => {
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});

it("moves with the arrow keys before focus is in the viewer, and only while it's open", () => {
  const go = vi.fn();
  show(go);
  press("ArrowRight");
  press("ArrowLeft");
  press("Enter");
  expect(go.mock.calls).toEqual([[1], [-1]]);
  show(null);
  press("ArrowRight");
  expect(go).toHaveBeenCalledTimes(2);
});

it("leaves the keys to a text field", () => {
  const go = vi.fn();
  show(go);
  const input = document.body.appendChild(document.createElement("input"));
  press("ArrowRight", input);
  expect(go).not.toHaveBeenCalled();
});
