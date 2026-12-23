// The app's screens. Hash history: the desktop app loads index.html from disk.
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { transitionKind } from "@/lib/motion";
import { validateSettingsSearch } from "@/lib/settings-link";
import { CarryScreen, validateCarrySearch } from "@/routes/carry";
import { Creator, type CreatorSearch, type CreatorStep } from "@/routes/creator";
import { Home } from "@/routes/home";
import { HostScreen } from "@/routes/host";
import { HostCreator, type HostNewSearch, type HostStep } from "@/routes/host-new";
import { HostServer, type ServerSearch, type ServerTab } from "@/routes/host-server";
import {
  INSTANCE_TABS,
  InstanceScreen,
  type InstanceSearch,
  type InstanceTab,
} from "@/routes/instance";
import { Library } from "@/routes/library";
import { ModsScreen, validateModsSearch } from "@/routes/mods";
import { Crashed, NotFound } from "@/routes/not-found";
import { SettingsScreen } from "@/routes/settings";
import type { SkinEditorSearch } from "@/routes/skin-editor";
import { ItemScreen, StoreScreen, validateStoreSearch } from "@/routes/store";
import { validateWardrobeSearch, WardrobeScreen } from "@/routes/wardrobe";

// The skin editor carries three.js; it loads on first use.
const SkinEditorScreen = lazy(() =>
  import("@/routes/skin-editor").then((m) => ({ default: m.SkinEditorScreen })),
);
const editorFallback = (
  <div className="grid flex-1 place-items-center text-sm text-muted-foreground">
    Opening the editor…
  </div>
);
const validateEditorSearch = (s: Record<string, unknown>): SkinEditorSearch => ({
  ...(typeof s.remix === "string" && /^[\w-]{1,64}$/.test(s.remix) ? { remix: s.remix } : {}),
  ...(typeof s.player === "string" && /^[A-Za-z0-9_]{1,16}$/.test(s.player)
    ? { player: s.player }
    : {}),
});

const root = createRootRoute({
  component: AppShell,
  notFoundComponent: NotFound,
  errorComponent: Crashed,
});

const home = createRoute({
  getParentRoute: () => root,
  path: "/",
  component: Home,
  // ?join: the menu's "Join Server…" lands on Play with the Join box focused.
  validateSearch: (s: Record<string, unknown>): { join?: boolean } =>
    s.join === true || s.join === "true" ? { join: true } : {},
});

const library = createRoute({
  getParentRoute: () => root,
  path: "/instances/",
  component: Library,
  // ?import=<path>: a CurseForge, Prism or MultiMC .zip dropped on the window (lib/drop-target).
  validateSearch: (s: Record<string, unknown>): { fresh?: string; import?: string } => ({
    ...(typeof s.fresh === "string" ? { fresh: s.fresh.slice(0, 64) } : {}),
    ...(typeof s.import === "string" && s.import.toLowerCase().endsWith(".zip")
      ? { import: s.import }
      : {}),
  }),
});

const STEPS: CreatorStep[] = ["start", "version", "modpack", "import", "customize"];
const creator = createRoute({
  getParentRoute: () => root,
  path: "/instances/new",
  component: Creator,
  validateSearch: (s: Record<string, unknown>): CreatorSearch => {
    const out: CreatorSearch = {};
    if (typeof s.step === "string" && STEPS.includes(s.step as CreatorStep))
      out.step = s.step as CreatorStep;
    if (typeof s.file === "string" && s.file.toLowerCase().endsWith(".mrpack")) out.file = s.file;
    if (
      typeof s.provider === "string" &&
      ["modrinth", "curseforge", "ftb", "atlauncher", "technic"].includes(s.provider)
    )
      out.provider = s.provider as CreatorSearch["provider"];
    if (s.from === "discover") out.from = "discover";
    return out;
  },
});

const carryRoute = createRoute({
  getParentRoute: () => root,
  path: "/instances/copy",
  component: CarryScreen,
  validateSearch: validateCarrySearch,
});

const instance = createRoute({
  getParentRoute: () => root,
  path: "/instances/$name",
  component: InstanceScreen,
  // ?tab=console: "Show the console when it starts" and the menu's Show Console land there.
  validateSearch: (s: Record<string, unknown>): InstanceSearch =>
    typeof s.tab === "string" && INSTANCE_TABS.includes(s.tab as InstanceTab)
      ? { tab: s.tab as InstanceTab }
      : {},
});
const mods = createRoute({
  getParentRoute: () => root,
  path: "/mods",
  component: ModsScreen,
  validateSearch: validateModsSearch,
});
const host = createRoute({ getParentRoute: () => root, path: "/host", component: HostScreen });
const SERVER_TABS: ServerTab[] = ["console", "files", "players", "backups", "features"];
const hostServer = createRoute({
  getParentRoute: () => root,
  path: "/host/$id",
  component: HostServer,
  validateSearch: (s: Record<string, unknown>): ServerSearch =>
    typeof s.tab === "string" && SERVER_TABS.includes(s.tab as ServerTab)
      ? { tab: s.tab as ServerTab }
      : {},
});
const HOST_STEPS: HostStep[] = ["start", "modpack", "instance", "paper", "finish"];
const hostNew = createRoute({
  getParentRoute: () => root,
  path: "/host/new",
  component: HostCreator,
  validateSearch: (s: Record<string, unknown>): HostNewSearch =>
    typeof s.step === "string" && HOST_STEPS.includes(s.step as HostStep)
      ? { step: s.step as HostStep }
      : {},
});
const wardrobe = createRoute({
  getParentRoute: () => root,
  path: "/wardrobe",
  // ?tab=cosmetics&item=<id>: the Store's "Show in Wardrobe" opens on that item.
  validateSearch: validateWardrobeSearch,
  component: function Wardrobe() {
    return <WardrobeScreen search={wardrobe.useSearch()} />;
  },
});
// The Store had a Locker; what you own is now the Wardrobe's Cosmetics tab.
const lockerRedirect = createRoute({
  getParentRoute: () => root,
  path: "/locker",
  beforeLoad: () => {
    throw redirect({ to: "/wardrobe", search: { tab: "cosmetics" } });
  },
});
// The editor lives on a pathless parent so the step from /wardrobe/new to
// /wardrobe/edit/$id after the first save keeps it mounted (undo history and strokes made
// while saving survive). Any other change of skin or search starts a fresh editor.
function SkinEditorRoute() {
  const params = useParams({ strict: false }) as { id?: string };
  const search = useSearch({ strict: false }) as SkinEditorSearch;
  const id = params.id;
  const fresh = id ? `edit:${id}` : `new:${search.remix ?? ""}:${search.player ?? ""}`;
  // A new skin's first save hands its editor over to /wardrobe/edit/$id under the same key.
  // `arrived`: the edit page has been reached; a later visit to /wardrobe/new is a fresh start.
  const [adopted, setAdopted] = useState<{ id: string; key: string; arrived: boolean } | null>(
    null,
  );
  const handingOver = adopted && (adopted.id === id || (!adopted.arrived && !id));
  const key = handingOver ? adopted.key : adopted?.key === fresh ? `${fresh}:next` : fresh;
  useEffect(() => {
    if (adopted && !adopted.arrived && adopted.id === id) setAdopted({ ...adopted, arrived: true });
  }, [adopted, id]);
  return (
    <Suspense fallback={editorFallback}>
      <SkinEditorScreen
        key={key}
        id={id}
        search={id ? undefined : search}
        onCreated={(created) => setAdopted({ id: created, key, arrived: false })}
      />
    </Suspense>
  );
}
const skinEditor = createRoute({
  getParentRoute: () => root,
  id: "skin-editor",
  component: SkinEditorRoute,
});
const wardrobeNew = createRoute({
  getParentRoute: () => skinEditor,
  path: "/wardrobe/new",
  validateSearch: validateEditorSearch,
});
const wardrobeEdit = createRoute({
  getParentRoute: () => skinEditor,
  path: "/wardrobe/edit/$id",
});
// The Store, and one page per item. The old ?tab=locker goes to the Wardrobe's Cosmetics.
const store = createRoute({
  getParentRoute: () => root,
  path: "/store",
  validateSearch: validateStoreSearch,
  beforeLoad: ({ search }) => {
    if (search.tab === "locker") throw redirect({ to: "/wardrobe", search: { tab: "cosmetics" } });
  },
  component: function Store() {
    return <StoreScreen search={store.useSearch()} />;
  },
});
const storeItem = createRoute({
  getParentRoute: () => root,
  path: "/store/item/$id",
  component: function StoreItem() {
    const { id } = storeItem.useParams();
    return <ItemScreen key={id} id={id} />;
  },
});
const settings = createRoute({
  getParentRoute: () => root,
  path: "/settings",
  component: SettingsScreen,
  // ?category=game, or ?setting=java to land on one setting (lib/settings-link.ts).
  validateSearch: validateSettingsSearch,
});

export const router = createRouter({
  routeTree: root.addChildren([
    home,
    library,
    creator,
    carryRoute,
    instance,
    mods,
    host,
    hostNew,
    hostServer,
    wardrobe,
    lockerRedirect,
    skinEditor.addChildren([wardrobeNew, wardrobeEdit]),
    store,
    storeItem,
    settings,
  ]),
  history: hashHistory(),
  defaultPreload: false,
  defaultViewTransition: {
    types: ({ fromLocation, toLocation }) =>
      transitionKind(
        fromLocation?.pathname,
        toLocation.pathname,
        (fromLocation?.search as { step?: string } | undefined)?.step,
        (toLocation.search as { step?: string }).step,
      ),
  },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

/** Hash history that leaves the page's own query out of routes. TanStack's hash history folds
 *  `location.search` (the demo's `?fake`, test flags like `?cfdown`) into the route's search,
 *  so `#/settings?setting=java` arrived as `setting=java?fake`. Flags stay in the page URL
 *  (`createHref` keeps them) and are read by the modules that want them; routes never see them. */
function hashHistory() {
  const win = window;
  return createBrowserHistory({
    window: win,
    parseLocation: () => {
      const hash = win.location.hash;
      const href = hash.length > 1 ? hash.slice(1) : "/";
      const h = href.indexOf("#");
      const q = href.indexOf("?");
      const end = (i: number) => (i < 0 ? href.length : i);
      const key = Math.random().toString(36).slice(2, 8);
      const state = win.history.state ?? { __TSR_index: 0, key, __TSR_key: key };
      return {
        href,
        pathname: href.slice(0, Math.min(end(h), end(q))),
        search: q > -1 && (h < 0 || q < h) ? href.slice(q, end(h)) : "",
        hash: h > -1 ? href.slice(h) : "",
        state,
      };
    },
    createHref: (href) => `${win.location.pathname}${win.location.search}#${href}`,
  });
}
