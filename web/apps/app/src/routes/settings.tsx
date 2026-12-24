// Settings: categories on the left, one category's settings on the right, and a search over
// all of them. Everything comes from components/settings/registry.tsx. Deep links
// (lib/settings-link.ts): ?category=game opens a category; ?setting=java opens its category,
// scrolls to it and highlights it for a moment.
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { SettingRow, SettingsSection } from "@/components/settings/parts";
import {
  CATEGORIES,
  type Category,
  categoryById,
  SETTINGS,
  type SettingDef,
  settingById,
} from "@/components/settings/registry";
import { useAdvanced } from "@/lib/advanced";
import { cn } from "@/lib/cn";
import { settingsLink } from "@/lib/settings-link";
import { searchSettings } from "@/lib/settings-search";

const always = () => true;
const HIGHLIGHT_MS = 1800;

export function SettingsScreen() {
  const search = useSearch({ from: "/settings" });
  const navigate = useNavigate();
  const advanced = useAdvanced();
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const target = search.setting ? settingById(search.setting) : undefined;
  const active: Category =
    categoryById(search.category ?? target?.category ?? "general") ?? (CATEGORIES[0] as Category);

  // A deep link to one setting: clear any search, then scroll to it, focus it and light it up.
  useEffect(() => {
    if (!target) return;
    setQuery("");
    let tries = 0;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const find = () => {
      const el = document.getElementById(`setting-${target.id}`);
      if (!el) {
        // Its row may wait on data (whether it's shown at all); give it a moment.
        if (tries++ < 60) frame = requestAnimationFrame(find);
        return;
      }
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
      el.focus({ preventScroll: true });
      setHighlight(target.id);
      timer = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    };
    frame = requestAnimationFrame(find);
    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
    };
  }, [target]);

  // A new category starts at its top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the category changes
  useEffect(() => {
    if (!target) scroller.current?.scrollTo({ top: 0 });
  }, [active.id]);

  // Ctrl/Cmd+F finds a setting.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const visible = (def: SettingDef) => !def.advanced || advanced || def.id === target?.id;
  const results = useMemo(
    () =>
      searchSettings(
        SETTINGS.filter((d) => !d.advanced || advanced),
        CATEGORIES.map((c) => c.id),
        query,
      ),
    [query, advanced],
  );
  const searching = query.trim().length > 0;
  const count = results.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header
        data-tauri-drag-region="deep"
        className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-8 pt-12 pb-6"
      >
        <h1 className="display text-4xl leading-none">Settings</h1>
        <search className="w-full max-w-sm">
          <label className="relative flex h-11 items-center rounded-md bg-sunken shadow-[0_4px_0_var(--color-edge)] focus-within:ring-3 focus-within:ring-ring/45">
            <span className="sr-only">Search settings</span>
            <Search className="pointer-events-none ml-3.5 size-4 shrink-0 text-muted-foreground" />
            <input
              ref={input}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  if (query) {
                    e.preventDefault();
                    setQuery("");
                  } else input.current?.blur();
                } else if (e.key === "Enter") {
                  const first = results[0]?.items[0];
                  if (first) {
                    e.preventDefault();
                    void navigate({ to: "/settings", search: { setting: first.id } });
                  }
                } else if (e.key === "ArrowDown") {
                  const next = scroller.current?.querySelector<HTMLElement>(
                    "a[href], button:not(:disabled), input, select, textarea, [tabindex='0']",
                  );
                  if (next) {
                    e.preventDefault();
                    next.focus();
                  }
                }
              }}
              placeholder="Search settings"
              aria-describedby="settings-search-count"
              spellCheck={false}
              autoComplete="off"
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  input.current?.focus();
                }}
                className="mr-1.5 grid size-8 place-items-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/45"
              >
                <X className="size-4" />
              </button>
            )}
          </label>
          <p id="settings-search-count" aria-live="polite" className="sr-only">
            {searching
              ? count
                ? `${count} ${count === 1 ? "setting matches" : "settings match"}`
                : "No settings match"
              : ""}
          </p>
        </search>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-x-10 px-8 md:flex-row">
        <nav aria-label="Settings categories" className="shrink-0 pb-4 md:w-56 md:pb-10">
          <ul className="flex flex-wrap gap-1 md:flex-col">
            {CATEGORIES.filter(
              // One with only advanced settings waits for them, unless a link opened it.
              (cat) =>
                cat.id === active.id || SETTINGS.some((d) => d.category === cat.id && visible(d)),
            ).map((cat) => {
              const current = !searching && cat.id === active.id;
              return (
                <li key={cat.id}>
                  <Link
                    to="/settings"
                    search={{ category: cat.id }}
                    onClick={() => setQuery("")}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-semibold outline-none transition-colors duration-150 ease-[var(--ease-out)] focus-visible:ring-3 focus-visible:ring-ring/45 [&_svg]:size-4.5",
                      current
                        ? "bg-primary text-primary-foreground shadow-[0_3px_0_var(--color-brand-edge)]"
                        : "text-muted-foreground hover:bg-raised hover:text-foreground",
                    )}
                  >
                    <cat.icon aria-hidden="true" />
                    {cat.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div ref={scroller} className="min-h-0 min-w-0 flex-1 overflow-y-auto pb-12">
          <div className="flex max-w-3xl flex-col gap-8 pt-1 pr-1">
            {searching ? (
              count === 0 ? (
                <div className="chunky flex flex-col gap-1 p-6">
                  <h2 className="font-bold">No settings match</h2>
                  <p className="text-sm text-muted-foreground">
                    Try another word, or pick a category on the left.
                    {!advanced && " Some settings only show with advanced options on (General)."}
                  </p>
                </div>
              ) : (
                results.map((group) => {
                  const cat = categoryById(group.category);
                  if (!cat) return null;
                  return (
                    <SettingsSection key={cat.id} id={`results-${cat.id}`} title={cat.label}>
                      {group.items.map((def) => (
                        <SettingItem key={def.id} def={def} highlighted={false} />
                      ))}
                    </SettingsSection>
                  );
                })
              )
            ) : (
              <CategoryPage
                category={active}
                visible={visible}
                highlight={highlight}
                key={active.id}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** One category: its title, then its settings under their section headings, with anything
 *  that removes or resets set apart at the end. */
function CategoryPage({
  category,
  visible,
  highlight,
}: {
  category: Category;
  visible: (def: SettingDef) => boolean;
  highlight: string | null;
}) {
  const defs = SETTINGS.filter((d) => d.category === category.id && visible(d));
  const sections = [...new Set(defs.map((d) => `${d.danger ? "1" : "0"}${d.section}`))].sort(
    (a, b) => Number(a[0]) - Number(b[0]),
  );
  return (
    <section aria-labelledby="settings-category" className="flex flex-col gap-8">
      <h2 id="settings-category" className="display text-2xl leading-none">
        {category.label}
      </h2>
      {defs.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Everything here is an advanced option. Turn on{" "}
          <Link
            {...settingsLink("show-advanced")}
            className="rounded-sm font-bold text-brand outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/45"
          >
            Show advanced options
          </Link>{" "}
          to see it.
        </p>
      )}
      {sections.map((key) => {
        const danger = key[0] === "1";
        const title = key.slice(1);
        return (
          <Fragment key={key}>
            <SettingsSection
              id={`${category.id}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
              title={title}
              danger={danger}
            >
              {defs
                .filter((d) => d.section === title && Boolean(d.danger) === danger)
                .map((def) => (
                  <SettingItem key={def.id} def={def} highlighted={highlight === def.id} />
                ))}
            </SettingsSection>
          </Fragment>
        );
      })}
    </section>
  );
}

function SettingItem({ def, highlighted }: { def: SettingDef; highlighted: boolean }) {
  const useShown = def.useShown ?? always;
  const shown = useShown();
  if (!shown) return null;
  const Control = def.control;
  const Extra = def.extra;
  return (
    <SettingRow
      id={def.id}
      label={def.label}
      description={def.description}
      layout={def.layout}
      highlighted={highlighted}
      extra={Extra && <Extra />}
    >
      <Control labelId={`setting-${def.id}-label`} descId={`setting-${def.id}-desc`} />
    </SettingRow>
  );
}
