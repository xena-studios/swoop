// The app's screens. Hash history: the desktop app loads index.html from disk.
import {
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { prefersCalm, transitionKind } from "@/lib/motion";
import { validateSettingsSearch } from "@/lib/settings-link";
import type { CreatorSearch, CreatorStep } from "@/routes/creator";
import { Home } from "@/routes/home";
import type { HostNewSearch, HostStep } from "@/routes/host-new";
import type { ServerSearch, ServerTab } from "@/routes/host-server";
import { Crashed, NotFound } from "@/routes/not-found";
import {
  INSTANCE_TABS,
  type InstanceSearch,
  type InstanceTab,
  validateCarrySearch,
  validateModsSearch,
  validateStoreSearch,
  validateWardrobeSearch,
} from "@/routes/search";
import type { SkinEditorSearch } from "@/routes/skin-editor";

// Every screen but Play loads apart from the first one. The router waits for a screen's code
// before it leaves the current one, so nothing blank shows in between, and `preloadScreens`
// fetches them all once the app is up.
const Library = lazyRouteComponent(() => import("@/routes/library"), "Library");
const Creator = lazyRouteComponent(() => import("@/routes/creator"), "Creator");
const CarryScreen = lazyRouteComponent(() => import("@/routes/carry"), "CarryScreen");
const InstanceScreen = lazyRouteComponent(() => import("@/routes/instance"), "InstanceScreen");
const ModsScreen = lazyRouteComponent(() => import("@/routes/mods"), "ModsScreen");
const HostScreen = lazyRouteComponent(() => import("@/routes/host"), "HostScreen");
const HostCreator = lazyRouteComponent(() => import("@/routes/host-new"), "HostCreator");
const HostServer = lazyRouteComponent(() => import("@/routes/host-server"), "HostServer");
const WardrobeScreen = lazyRouteComponent(() => import("@/routes/wardrobe"), "WardrobeScreen");
const StoreScreen = lazyRouteComponent(() => import("@/routes/store"), "StoreScreen");
const ItemScreen = lazyRouteComponent(() => import("@/routes/store"), "ItemScreen");
const StatsScreen = lazyRouteComponent(() => import("@/routes/stats"), "StatsScreen");
const SettingsScreen = lazyRouteComponent(() => import("@/routes/settings"), "SettingsScreen");

/** Load the other screens' code, one at a time, so opening one never waits for it. */
export async function preloadScreens() {
  for (const screen of [
    Library,
    InstanceScreen,
    Creator,
    ModsScreen,
    SettingsScreen,
    WardrobeScreen,
    StoreScreen,
    ItemScreen,
    CarryScreen,
    HostScreen,
    HostCreator,
    HostServer,
    StatsScreen,
  ])
    await screen.preload?.();
}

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
const stats = createRoute({ getParentRoute: () => root, path: "/stats", component: StatsScreen });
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
  component: WardrobeScreen,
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
  component: StoreScreen,
});
const storeItem = createRoute({
  getParentRoute: () => root,
  path: "/store/item/$id",
  component: ItemScreen,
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
    stats,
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
    // With reduced motion there's nothing to show, and the browser would still picture the whole
    // window twice first, which takes seconds without a graphics card.
    types: ({ fromLocation, toLocation }) =>
      !prefersCalm() &&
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
