import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Compass,
  CornerDownLeft,
  Download,
  Home,
  LayoutGrid,
  Play,
  Plus,
  Search,
  Server,
  Settings,
  Shirt,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  SquareTerminal,
  TriangleAlert,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { ImportDialog } from "@/components/import-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { playFailed, power, powerQueries } from "@/lib/power";
import { queries } from "@/lib/queries";
import { type ShortcutId, shortcutLabel } from "@/lib/shortcuts";
import { CONFIRM_COMMANDS_EVENT, type ConfirmCommands, call, inDesktop } from "@/lib/swoop";

/** The command palette, the "run this instance's commands?" check, and desktop shortcuts
 *  (`swoop://launch/<instance>`). Mounted once in the app shell. */
export function PowerOverlays() {
  return (
    <>
      <CommandPalette />
      <CommandsCheck />
      <LaunchLinks />
    </>
  );
}

// ---------- the command palette ----------

interface Entry {
  id: string;
  label: string;
  hint?: string;
  /** More words it's found by, not shown. */
  keywords?: string;
  /** The menu bar's key for it (lib/shortcuts), shown on the right. */
  shortcut?: ShortcutId;
  icon: ReactNode;
  group: string;
  run: () => void;
}

/** Palette entries the menu bar also has, and its key for them. (The palette's "Import" is
 *  from another launcher; the menu bar's ⌘O imports a modpack, so it has no key here.) */
const PALETTE_KEYS: Record<string, ShortcutId> = {
  home: "home",
  instances: "instances",
  mods: "mods",
  wardrobe: "wardrobe",
  store: "store",
  host: "host",
  settings: "settings",
  new: "new",
};

function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [importing, setImporting] = useState(false);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const instances = useQuery(queries.instances());
  const prefs = useQuery(powerQueries.prefs());
  // Settings' own list, fetched when the palette first opens: it brings every control with it.
  const [registry, setRegistry] = useState<typeof import("@/components/settings/registry")>();
  useEffect(() => {
    if (open) void import("@/components/settings/registry").then(setRegistry);
  }, [open]);
  const list = useRef<HTMLUListElement>(null);
  // Opened from the keyboard, the palette has no trigger: remember what had focus so closing
  // it puts the player back there.
  const returnTo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => {
          if (!o && document.activeElement instanceof HTMLElement) {
            returnTo.current = document.activeElement;
          }
          return !o;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
    }
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const go = (to: string) => () => void navigate({ to });
    const nav: Entry[] = [
      { id: "home", label: "Play", icon: <Home />, group: "Go to", run: go("/") },
      {
        id: "instances",
        label: "Library",
        icon: <LayoutGrid />,
        group: "Go to",
        run: go("/instances"),
      },
      { id: "mods", label: "Discover", icon: <Compass />, group: "Go to", run: go("/mods") },
      { id: "wardrobe", label: "Wardrobe", icon: <Shirt />, group: "Go to", run: go("/wardrobe") },
      {
        id: "cosmetics",
        label: "Cosmetics",
        hint: "In the Wardrobe",
        icon: <Sparkles />,
        group: "Go to",
        run: () => void navigate({ to: "/wardrobe", search: { tab: "cosmetics" } }),
      },
      { id: "store", label: "Store", icon: <ShoppingBag />, group: "Go to", run: go("/store") },
      { id: "host", label: "Host", icon: <Server />, group: "Go to", run: go("/host") },
      {
        id: "settings",
        label: "Settings",
        icon: <Settings />,
        group: "Go to",
        run: go("/settings"),
      },
      { id: "new", label: "New instance", icon: <Plus />, group: "Do", run: go("/instances/new") },
      {
        id: "import",
        label: "Import from another launcher…",
        icon: <Download />,
        group: "Do",
        run: () => setImporting(true),
      },
      {
        id: "advanced",
        label: prefs.data?.show_advanced ? "Hide advanced options" : "Show advanced options",
        icon: <SlidersHorizontal />,
        group: "Do",
        run: () =>
          void power("prefs_set", {
            prefs: {
              ...(prefs.data ?? { show_advanced: false }),
              show_advanced: !prefs.data?.show_advanced,
            },
          })
            .then(() => qc.invalidateQueries({ queryKey: powerQueries.prefs().queryKey }))
            .catch((e: Error) => toast.error("Couldn't change that", e.message)),
      },
    ];
    const inst: Entry[] = (instances.data ?? []).flatMap((i) => [
      {
        id: `play:${i.name}`,
        label: `Play ${i.name}`,
        hint: `${i.game_version}${i.group ? ` · ${i.group}` : ""}`,
        icon: <Play />,
        group: "Instances",
        run: () =>
          void call("play", { name: i.name, server: null }).catch((e: Error) =>
            playFailed(e, i.name),
          ),
      },
      {
        id: `open:${i.name}`,
        label: `Open ${i.name}`,
        hint: "Console, content, worlds, settings",
        icon: <SquareTerminal />,
        group: "Instances",
        run: () => void navigate({ to: "/instances/$name", params: { name: i.name } }),
      },
    ]);
    // Every Settings category and setting (components/settings/registry.tsx), when searched.
    const advanced = prefs.data?.show_advanced ?? false;
    const settings: Entry[] = [
      ...(registry?.CATEGORIES ?? []).map((c) => ({
        id: `settings:${c.id}`,
        label: `Settings: ${c.label}`,
        icon: <c.icon />,
        group: "Settings",
        run: () => void navigate({ to: "/settings", search: { category: c.id } }),
      })),
      ...(registry?.SETTINGS ?? [])
        .filter((d) => !d.advanced || advanced)
        .map((d) => ({
          id: `setting:${d.id}`,
          label: d.label,
          hint: registry?.categoryById(d.category)?.label ?? "Settings",
          keywords: (d.keywords ?? []).join(" "),
          icon: <Settings />,
          group: "Settings",
          run: () => void navigate({ to: "/settings", search: { setting: d.id } }),
        })),
    ];
    // The menu bar's keys for the same commands (lib/shortcuts.ts).
    for (const e of nav) if (e.id in PALETTE_KEYS) e.shortcut = PALETTE_KEYS[e.id];
    return [...nav, ...inst, ...settings];
  }, [instances.data, prefs.data, registry, navigate, qc]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.filter((e) => !/^(open|settings?):/.test(e.id));
    const words = q.split(/\s+/);
    return entries
      .map((e) => ({ e, text: `${e.label} ${e.hint ?? ""} ${e.keywords ?? ""}`.toLowerCase() }))
      .filter(({ text }) => words.every((w) => text.includes(w)))
      .sort((a, b) => Number(!a.text.startsWith(q)) - Number(!b.text.startsWith(q)))
      .map(({ e }) => e);
  }, [entries, query]);

  const run = (e: Entry | undefined) => {
    if (!e) return;
    setOpen(false);
    e.run();
  };
  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  let lastGroup = "";
  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          finalFocus={returnTo}
          className="top-[18%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg"
        >
          <DialogTitle className="sr-only">Commands</DialogTitle>
          <div className="flex items-center gap-3 border-b border-rule px-4">
            <Search className="size-4 text-muted-foreground" />
            <input
              autoFocus
              aria-label="Search commands and instances"
              placeholder="Go to, play, or do something…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, shown.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  run(shown[active]);
                }
              }}
              className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
            <kbd className="rounded-sm bg-sunken px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground">
              esc
            </kbd>
          </div>
          <ul
            ref={list}
            // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a combobox's results list; the input keeps focus
            role="listbox"
            aria-label="Results"
            className="max-h-80 overflow-y-auto p-2"
          >
            {shown.length === 0 && (
              <li className="px-3 py-6 text-center text-muted-foreground">Nothing matches.</li>
            )}
            {shown.map((e, i) => {
              const header = e.group !== lastGroup;
              lastGroup = e.group;
              return (
                <li key={e.id} role="presentation">
                  {header && <p className="pixel-label px-3 pt-2 pb-1">{e.group}</p>}
                  {/* biome-ignore lint/a11y/useFocusableInteractive: the input keeps focus; arrows move the active option */}
                  <div
                    role="option"
                    aria-selected={i === active}
                    data-index={i}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(e)}
                    onKeyDown={() => {}}
                    className={cn(
                      "flex cursor-default items-center gap-3 rounded-md px-3 py-2 [&_svg]:size-4",
                      i === active
                        ? "bg-brand-wash text-foreground [&_svg]:text-brand"
                        : "[&_svg]:text-muted-foreground",
                    )}
                  >
                    {e.icon}
                    <span className="min-w-0 flex-1 truncate font-semibold">{e.label}</span>
                    {e.hint && (
                      <span className="truncate text-xs text-muted-foreground">{e.hint}</span>
                    )}
                    {e.shortcut && (
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-xs font-medium tracking-wide text-muted-foreground"
                      >
                        {shortcutLabel(e.shortcut)}
                      </span>
                    )}
                    {i === active && <CornerDownLeft className="size-3.5 text-muted-foreground" />}
                  </div>
                </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
      <ImportDialog open={importing} onOpenChange={setImporting} />
    </>
  );
}

// ---------- "this instance runs commands: allow?" ----------

/** Raised by `call("play")` and `call("join_server")` (lib/swoop.ts) when an instance's
 *  commands need the player's OK. */
export const CONFIRM_EVENT = CONFIRM_COMMANDS_EVENT;

function CommandsCheck() {
  const [asked, setAsked] = useState<ConfirmCommands | null>(null);
  const name = asked?.name ?? null;
  const setName = (n: null) => setAsked(n);
  const client = useQueryClient();
  const navigate = useNavigate();
  const instances = useQuery(queries.instances());
  const inst = instances.data?.find((i) => i.name === name);
  useEffect(() => {
    const on = (e: Event) => setAsked((e as CustomEvent<ConfirmCommands>).detail);
    window.addEventListener(CONFIRM_EVENT, on);
    return () => window.removeEventListener(CONFIRM_EVENT, on);
  }, []);
  const allow = useMutation({
    mutationFn: async () => {
      if (!asked) return;
      await power("approve_commands", { name: asked.name });
      // Carry on with what asked: the join (it installs the server's pack and joins it),
      // or the play with its server.
      if (!asked.join) return void (await call("play", { name: asked.name, server: asked.server }));
      const joined = await call("join_server", asked.join);
      await client.invalidateQueries({ queryKey: queries.instances().queryKey });
      void navigate({ to: "/instances/$name", params: { name: joined } });
    },
    onSuccess: () => setAsked(null),
    onError: (e) => playFailed(e, asked?.name),
  });
  const o = inst?.launch ?? {};
  const rows = [
    ["Runs the game through", o.wrapper],
    ["Before launch", o.pre_launch],
    ["After the game exits", o.post_exit],
  ].filter(([, v]) => v) as [string, string][];
  return (
    <Dialog open={name !== null} onOpenChange={(open) => !open && setName(null)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TriangleAlert className="size-5 text-warn" /> {name} runs commands
          </DialogTitle>
          <DialogDescription>
            These run on your computer with your permissions. Allow them only if you know what they
            do. Swoop asks again if they change.
          </DialogDescription>
        </DialogHeader>
        <dl className="flex flex-col gap-3">
          {rows.map(([label, cmd]) => (
            <div key={label}>
              <dt className="pixel-label">{label}</dt>
              <dd className="selectable mt-1 rounded-md bg-terminal px-3 py-2 font-mono text-xs break-all text-terminal-text">
                {cmd}
              </dd>
            </div>
          ))}
        </dl>
        <DialogFooter>
          <Button variant="secondary" onClick={() => setName(null)}>
            Don't run them
          </Button>
          <Button onClick={() => allow.mutate()} disabled={allow.isPending}>
            {asked?.join ? "Allow and join" : "Allow and play"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- desktop shortcuts ----------

function LaunchLinks() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!inDesktop) return;
    // Swoop's own shortcuts carry this install's key (`trusted`) and play right away; any
    // other swoop://launch link (a web page can open one) only opens the instance.
    type LaunchLink = { name: string; trusted: boolean };
    const launch = ({ name, trusted }: LaunchLink) => {
      void navigate({ to: "/instances/$name", params: { name } });
      if (trusted) void call("play", { name, server: null }).catch((e: Error) => playFailed(e));
    };
    // The event only says a link is waiting. Taking it is what acts on it, and Rust hands
    // each link over once, so the next window (after a game) can't launch it again.
    const take = () =>
      void invoke<LaunchLink | null>("take_launch_link").then((l) => l && launch(l));
    let stopped = false;
    let stop: (() => void) | undefined;
    void listen("launch-link", take).then((u) => {
      if (stopped) return u();
      stop = u;
      // Then the one that opened Swoop or this window, if any.
      take();
    });
    return () => {
      stopped = true;
      stop?.();
    };
  }, [navigate]);
  return null;
}
