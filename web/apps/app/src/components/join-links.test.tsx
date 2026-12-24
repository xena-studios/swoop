import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { JoinLink } from "@/lib/swoop";

const rust = vi.hoisted(() => ({
  waiting: null as JoinLink | null,
  announce: () => {},
  calls: [] as string[],
  start: vi.fn(),
}));

vi.mock("@/lib/swoop", () => ({
  // Like Rust: the link is handed over once.
  call: async (command: string) => {
    rust.calls.push(command);
    const link = rust.waiting;
    rust.waiting = null;
    return link;
  },
  on: async (_event: string, handler: () => void) => {
    rust.announce = handler;
    return () => {};
  },
}));
vi.mock("@/components/join", () => ({ useJoin: () => ({ start: rust.start, confirm: null }) }));

const { JoinLinks } = await import("./join-links");

const link: JoinLink = { address: "play.example.net:25570", pack: "modrinth:AbC123" };
let root: Root;

async function open() {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<JoinLinks />));
}

function button(text: string) {
  const all = [...document.querySelectorAll("button")];
  return all.find((b) => b.textContent === text);
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  rust.waiting = null;
  rust.calls = [];
  rust.start.mockClear();
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
});

it("contacts a link's server only after the player says yes", async () => {
  rust.waiting = link;
  await open();
  expect(document.body.textContent).toContain(link.address);
  expect(rust.start).not.toHaveBeenCalled();
  expect(new Set(rust.calls)).toEqual(new Set(["take_join_link"]));

  await act(async () => button("Join")?.click());
  expect(rust.start).toHaveBeenCalledExactlyOnceWith(link.address, link.pack, true);
});

it("drops the link on Cancel, and asks for one that arrives later", async () => {
  await open();
  expect(button("Join")).toBeUndefined();
  rust.waiting = link;
  await act(async () => rust.announce());
  await act(async () => button("Cancel")?.click());
  expect(rust.start).not.toHaveBeenCalled();
  // A second announcement of the same link finds nothing.
  rust.calls = [];
  await act(async () => rust.announce());
  expect(rust.calls).toEqual(["take_join_link"]);
  expect(rust.start).not.toHaveBeenCalled();
});
