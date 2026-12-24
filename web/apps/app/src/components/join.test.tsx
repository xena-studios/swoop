import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { JoinInfo, JoinPreview } from "@/lib/swoop";

const rust = vi.hoisted(() => ({
  calls: [] as [string, unknown][],
  answers: {} as Record<string, unknown>,
}));

vi.mock("@/lib/swoop", () => ({
  call: async (command: string, args: unknown) => {
    rust.calls.push([command, args]);
    return rust.answers[command];
  },
}));
vi.mock("@/lib/queries", () => ({
  queries: {
    instances: () => ({ queryKey: ["instances"] }),
    recentServers: () => ({ queryKey: ["recent"] }),
  },
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => () => {} }));

const { useJoin } = await import("./join");

const address = "play.example.net";
const preview: JoinPreview = {
  address,
  game: "1.20.1",
  loader: "fabric",
  pack: "https://packs.example.net/smp.mrpack",
  online: 1,
  max: 20,
  latency_ms: 10,
};
const info: JoinInfo = {
  address,
  game: "1.20.1",
  loader: "fabric",
  pack: null,
  instance: address,
  online: 1,
  max: 20,
  latency_ms: 10,
  motd: "",
  swoop: true,
};
let root: Root;
let join: ReturnType<typeof useJoin>;

function Page() {
  join = useJoin();
  return join.confirm;
}

/** Runs `what`, then lets the mutations it started finish. */
async function settle(what: () => void) {
  await act(async () => {
    what();
    await new Promise((r) => setTimeout(r, 20));
  });
}

const commands = () => rust.calls.map(([command]) => command);

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  rust.calls = [];
  rust.answers = { inspect_join: preview, plan_join: info, join_server: address };
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <Page />
      </QueryClientProvider>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
});

it("shows where a link's pack comes from before downloading it", async () => {
  await settle(() => join.start(address, null, true));
  expect(commands()).toEqual(["inspect_join"]);
  expect(document.body.textContent).toContain(preview.pack);

  const button = [...document.querySelectorAll("button")].find(
    (b) => b.textContent === "Download modpack",
  );
  await settle(() => button?.click());
  expect(rust.calls.slice(1)).toEqual([
    ["plan_join", { address, pack: null, fromLink: true }],
    ["join_server", { address, pack: null, fromLink: true, confirmedPack: null }],
  ]);
});

it("goes straight on when a link's server has no pack", async () => {
  rust.answers.inspect_join = { ...preview, pack: null };
  await settle(() => join.start(address, null, true));
  expect(commands()).toEqual(["inspect_join", "plan_join", "join_server"]);
});

it("plans a typed address right away", async () => {
  await settle(() => join.start(address));
  expect(rust.calls).toEqual([
    ["plan_join", { address, pack: null, fromLink: false }],
    ["join_server", { address, pack: null, fromLink: false, confirmedPack: null }],
  ]);
});
