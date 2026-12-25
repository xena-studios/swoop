import { Menu } from "@base-ui/react/menu";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowUpRight, Check, ChevronsUpDown, Plus, Server, Users, Wifi, X } from "lucide-react";
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AccountPopover } from "@/components/account-skin";
import { Backdrop } from "@/components/backdrop";
import { Wordmark } from "@/components/brand";
import { useStop } from "@/components/cancel-install";
import { Card } from "@/components/card";
import { NewsContextMenu, RecentServerContextMenu, useForgetServer } from "@/components/home-menus";
import { InputAction } from "@/components/input-action";
import { InstanceContextMenu } from "@/components/instance-actions";
import { useJoin } from "@/components/join";
import { InstanceIcon, PlayerHead } from "@/components/pixel";
import { PlayButton } from "@/components/play-button";
import { PlayProblem } from "@/components/play-problem";
import { StateLabel } from "@/components/state";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { loaderLabel, percent } from "@/lib/format";
import { openPage } from "@/lib/help";
import { useLive } from "@/lib/live";
import { prefersCalm, useEntrance } from "@/lib/motion";
import { newsDate, newsQuery } from "@/lib/news";
import { signInLink, usePlayer } from "@/lib/player";
import { playFailed } from "@/lib/power";
import { queries } from "@/lib/queries";
import { loadSelected, saveSelected } from "@/lib/selected";
import { call, type Instance } from "@/lib/swoop";

/** Focus the Join box that's on screen (the side card, or the field on narrow windows). */
function focusJoin() {
  const inputs = document.querySelectorAll<HTMLInputElement>('input[aria-label="Server address"]');
  const visible = [...inputs].find((i) => i.offsetParent !== null);
  visible?.focus();
  visible?.scrollIntoView({ block: "nearest", behavior: prefersCalm() ? "auto" : "smooth" });
}

export function Home() {
  const instances = useQuery(queries.instances());
  const [selected, setSelected] = useState(loadSelected);
  const list = instances.data ?? [];
  const current = list.find((i) => i.name === selected) ?? list[0];
  const search = useSearch({ from: "/" });
  // The menu's "Join Server…".
  useEffect(() => {
    if (search.join) requestAnimationFrame(focusJoin);
  }, [search.join]);

  return (
    <div className="relative flex min-h-0 flex-1">
      <Backdrop />
      {/* Play fits the window: the wordmark top left, Play bottom left, and the side column
          trims its news to what fits. It only scrolls when zoomed far in. */}
      <div className="relative flex min-h-0 flex-1 gap-6 overflow-y-auto px-10 pt-12 pb-10 [@media(max-height:700px)]:pt-8 [@media(max-height:700px)]:pb-8">
        <div className="flex min-w-0 flex-1 flex-col">
          <header data-tauri-drag-region="deep" className="flex items-start justify-between gap-4">
            <div>
              <h1>
                <Wordmark className="text-[3.25rem] text-foreground" />
              </h1>
            </div>
            <AccountChip />
          </header>
          <div className="flex-1" />
          {!instances.isPending && list.length === 0 ? (
            <NoInstances />
          ) : (
            <PlayPanel
              instances={list}
              current={current}
              loading={instances.isPending}
              onSelect={(name) => {
                setSelected(name);
                saveSelected(name);
              }}
            />
          )}
          {/* Narrow windows have no side column: joining comes along under Play. */}
          <div className="mt-6 w-full max-w-md lg:hidden">
            <JoinField />
          </div>
        </div>
        <aside className="flex w-[22rem] shrink-0 flex-col gap-6 max-lg:hidden">
          <JoinCard />
          <NewsCard />
        </aside>
      </div>
    </div>
  );
}

/** Everything was deleted, or setting up was skipped. */
function NoInstances() {
  return (
    <div className="flex max-w-md flex-col items-start gap-4">
      <div>
        <h2 className="display text-3xl leading-none">No instances yet</h2>
        <p className="mt-3 text-muted-foreground">
          An instance is one Minecraft version with its own mods, worlds and settings.
        </p>
      </div>
      <Link to="/instances/new" className={buttonVariants({ size: "lg" })}>
        <Plus /> New instance
      </Link>
    </div>
  );
}

function AccountChip() {
  const { player } = usePlayer();
  return (
    <AccountPopover hint=", your player">
      <span className="press flex items-center gap-3 rounded-lg bg-raised/90 py-2 pr-4 pl-2 shadow-[0_4px_0_var(--color-edge)] backdrop-blur transition-[translate,box-shadow] duration-100 active:translate-y-[4px] active:shadow-none">
        <PlayerHead uuid={player?.uuid} className="size-9" />
        <span className="flex flex-col">
          <span className="text-sm font-extrabold">{player?.name ?? "Player"}</span>
          <span className="pixel-label text-[0.6875rem]">{player?.label ?? "…"}</span>
        </span>
      </span>
    </AccountPopover>
  );
}

function PlayPanel({
  instances,
  current,
  loading,
  onSelect,
}: {
  instances: Instance[];
  current: Instance | undefined;
  loading: boolean;
  onSelect: (name: string) => void;
}) {
  const navigate = useNavigate();
  const live = useLive(current?.name ?? "");
  const play = useMutation({
    mutationFn: (name: string) => call("play", { name, server: null }),
    onError: (e, name) => playFailed(e, name),
  });
  const stop = useStop(current?.name ?? "");
  const { needsSignIn } = usePlayer();
  const pct = percent(live.done, live.total);

  if (loading)
    return (
      <div aria-hidden="true" className="flex flex-col gap-5">
        <div className="skeleton h-20 w-80 rounded-lg" />
        <div className="skeleton h-[4.5rem] w-64 rounded-lg" />
        <div className="h-5" />
      </div>
    );
  if (!current) return null;

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <InstanceContextMenu inst={current}>
        <Menu.Root>
          <Menu.Trigger className="press group flex w-fit max-w-full items-center gap-4 rounded-lg bg-raised/90 py-3 pr-5 pl-3 text-left shadow-[0_4px_0_var(--color-edge)] backdrop-blur outline-none transition-[translate,box-shadow] duration-100 focus-visible:ring-3 focus-visible:ring-ring/45 active:translate-y-[4px] active:shadow-none">
            <span className="grid size-14 place-items-center rounded-md bg-sunken">
              <InstanceIcon inst={current} className="size-9" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xl font-extrabold">{current.name}</span>
              <span className="pixel-label mt-0.5 block">
                {current.game_version} · {loaderLabel[current.loader]}
              </span>
            </span>
            <ChevronsUpDown className="ml-2 size-5 text-muted-foreground" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner side="top" align="start" sideOffset={10} className="z-50 outline-none">
              <Menu.Popup className="min-w-72 origin-[var(--transform-origin)] rounded-lg bg-raised p-2 shadow-[0_6px_0_var(--color-edge),0_20px_50px_rgb(0_0_0/0.5)] outline-none transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
                {instances.map((i) => (
                  <Menu.Item
                    key={i.name}
                    onClick={() => onSelect(i.name)}
                    className="flex cursor-default items-center gap-3 rounded-md px-2.5 py-2 outline-none select-none data-highlighted:bg-muted"
                  >
                    <InstanceIcon inst={i} className="size-6" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{i.name}</span>
                      <span className="pixel-label text-[0.6875rem]">{i.game_version}</span>
                    </span>
                    {i.name === current.name && <Check className="size-4 text-brand" />}
                  </Menu.Item>
                ))}
                <Menu.Separator className="my-1.5 h-px bg-rule" />
                <Menu.Item
                  onClick={() => void navigate({ to: "/instances/new" })}
                  className="flex cursor-default items-center gap-3 rounded-md px-2.5 py-2 font-bold text-brand outline-none select-none data-highlighted:bg-muted"
                >
                  <Plus className="size-5" /> New instance
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </InstanceContextMenu>

      <div className="flex items-center gap-5">
        <PlayButton
          size="play"
          state={live.state}
          pct={pct}
          starting={play.isPending}
          playLabel={needsSignIn ? "Sign in to play" : "Play"}
          onPlay={() => (needsSignIn ? void navigate(signInLink) : play.mutate(current.name))}
          onStop={() => stop.mutate()}
        />
        {live.state !== "stopped" && (
          <span className="animate-in fade-in slide-in-from-left-1 duration-200">
            <StateLabel state={live.state} />
          </span>
        )}
      </div>

      {/* Always takes its line, so the panel doesn't jump when an install starts. */}
      <p
        aria-live="polite"
        className={cn(
          "flex h-5 max-w-md items-center gap-3 text-sm transition-opacity duration-200",
          live.state === "installing" ? "opacity-100" : "opacity-0",
        )}
      >
        <span className="truncate font-semibold">{live.stage ?? "Preparing"}</span>
        {pct !== null && (
          <span className="font-mono text-muted-foreground tabular-nums">{pct}%</span>
        )}
      </p>
      <PlayProblem instance={current.name} className="max-w-md" />
    </div>
  );
}

/** Joining from Play. While nobody can play yet, it leads to signing in instead of installing
 *  a server's setup first. */
function useHomeJoin() {
  const join = useJoin();
  const navigate = useNavigate();
  const { needsSignIn } = usePlayer();
  return {
    ...join,
    start: (address: string) => (needsSignIn ? void navigate(signInLink) : join.start(address)),
    action: needsSignIn ? "Sign in" : "Join",
  };
}

function JoinCard() {
  const [address, setAddress] = useState("");
  const recent = useQuery(queries.recentServers());
  const join = useHomeJoin();
  return (
    <Card
      title="Join a server"
      bodyClassName="flex flex-col gap-5 p-5"
      className="bg-raised/95 backdrop-blur"
    >
      <InputAction
        label="Server address"
        value={address}
        onChange={setAddress}
        onSubmit={() => join.start(address)}
        placeholder="play.example.net"
        action={join.action}
        busy={join.busy}
        mono
      />
      {(recent.data?.length ?? 0) > 0 && (
        <div className="flex flex-col gap-1">
          <p className="pixel-label mb-1">Recent</p>
          {recent.data?.map((a) => (
            <RecentServer key={a} address={a} onJoin={() => join.start(a)} busy={join.busy} />
          ))}
        </div>
      )}
      {join.confirm}
    </Card>
  );
}

/** The join field alone, for windows too narrow for the side column. */
function JoinField() {
  const [address, setAddress] = useState("");
  const join = useHomeJoin();
  return (
    <div className="flex flex-col gap-2">
      <p className="pixel-label">Join a server</p>
      <InputAction
        label="Server address"
        value={address}
        onChange={setAddress}
        onSubmit={() => join.start(address)}
        placeholder="play.example.net"
        action={join.action}
        busy={join.busy}
        mono
        className="bg-raised/80 backdrop-blur"
      />
      {join.confirm}
    </div>
  );
}

function RecentServer({
  address,
  onJoin,
  busy,
}: {
  address: string;
  onJoin: () => void;
  busy: boolean;
}) {
  const ping = useQuery(queries.ping(address));
  const forget = useForgetServer(address);
  const ms = ping.data?.latency_ms;
  const bars = ms === undefined ? 0 : ms < 80 ? 4 : ms < 150 ? 3 : ms < 300 ? 2 : 1;
  return (
    <RecentServerContextMenu address={address} onJoin={onJoin} busy={busy}>
      <div className="group/server flex items-center gap-2 rounded-md px-2 py-2 transition-[background-color,scale] duration-150 ease-[var(--ease-out)] hover:bg-sunken has-[button:active]:scale-[0.985] has-[button:active]:duration-100">
        <button
          type="button"
          onClick={onJoin}
          disabled={busy}
          className="-m-1 flex min-w-0 flex-1 items-center gap-3 rounded-md p-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/45"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-sm bg-sunken">
            <Server className="size-4 text-muted-foreground" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-mono text-sm">{address}</span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {ping.isError ? (
                <span className="text-danger-text">Offline</span>
              ) : ping.data ? (
                <>
                  <Users className="size-3" />
                  <span className="tabular-nums">
                    {ping.data.online}/{ping.data.max}
                  </span>
                  <Wifi className="ml-1 size-3" />
                  <span className="tabular-nums">{ms} ms</span>
                </>
              ) : (
                "Pinging…"
              )}
            </span>
          </span>
          <span aria-hidden="true" className="flex items-end gap-0.5">
            {[1, 2, 3, 4].map((b) => (
              <span
                key={b}
                className={cn("w-1 rounded-[1px]", b <= bars ? "bg-ok" : "bg-muted")}
                style={{ height: `${b * 3 + 2}px` }}
              />
            ))}
          </span>
        </button>
        <button
          type="button"
          aria-label={`Forget ${address}`}
          onClick={() => forget.mutate()}
          disabled={forget.isPending}
          className="grid size-6 place-items-center rounded-sm text-muted-foreground opacity-0 transition-opacity group-hover/server:opacity-100 hover:text-foreground focus-visible:opacity-100"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </RecentServerContextMenu>
  );
}

function NewsCard() {
  // The site's news (lib/news.ts): the last copy shows at once, then it refreshes.
  const news = useQuery(newsQuery());
  const items = news.data.items.slice(0, 4);
  const entering = useEntrance();
  const fit = useNewsFit(items.length);

  return (
    // The space under the Join card. The card takes only what its whole posts need; when not
    // even one fits, it steps aside (still laid out, so it can be measured again).
    <div ref={fit.slot} className="relative min-h-0 flex-1">
      <div
        ref={fit.card}
        className={cn(fit.count === 0 && "invisible absolute inset-x-0 top-0")}
        inert={fit.count === 0 || undefined}
      >
        <Card
          title="What's new"
          actions={
            <button
              type="button"
              onClick={() => openPage(news.data.home)}
              className="group pixel-label flex items-center gap-1 rounded-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              All news
              <ArrowUpRight className="size-3.5 text-brand transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none" />
            </button>
          }
          bodyClassName="p-2"
          className="bg-raised/95 backdrop-blur"
        >
          <div
            ref={fit.list}
            data-enter={entering || undefined}
            className="relative flex flex-col gap-1 overflow-hidden"
            style={fit.height === null ? undefined : { height: fit.height }}
          >
            {items.length === 0 ? (
              <p className="p-3 text-sm text-muted-foreground">No news yet.</p>
            ) : (
              items.map((n, i) => (
                <NewsContextMenu
                  key={n.id}
                  item={n}
                  render={
                    <button
                      type="button"
                      onClick={() => openPage(n.url)}
                      // Posts past what fits stay laid out (to measure) but can't be seen or reached.
                      inert={i >= fit.count || undefined}
                      style={{ "--i": i } as CSSProperties}
                      className={cn(
                        "group flex shrink-0 flex-col gap-1 rounded-lg p-3 text-left transition-colors duration-150 hover:bg-foreground/5 active:bg-foreground/8",
                        i >= fit.count && "invisible",
                      )}
                    />
                  }
                >
                  <time dateTime={n.date} className="pixel-label text-brand">
                    {newsDate(n.date)}
                  </time>
                  <h3 className="flex items-start justify-between gap-2 font-extrabold">
                    {n.title}
                    <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-brand opacity-0 transition-[opacity,translate] duration-200 ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />
                  </h3>
                  <p className="line-clamp-3 text-sm text-muted-foreground">{n.summary}</p>
                </NewsContextMenu>
              ))
            )}
          </div>
          {news.isError && (
            <p className="px-3 pt-1 pb-2 text-xs text-muted-foreground">
              Couldn't check for new posts. Showing the last copy.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}

/** How many whole posts fit in the space under the Join card, and the list's height for them.
 *  Posts are never cut off: the rest wait behind "All news". */
function useNewsFit(total: number) {
  const slot = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ count: number; height: number | null }>({
    count: total,
    height: null,
  });

  useLayoutEffect(() => {
    const s = slot.current;
    const c = card.current;
    const l = list.current;
    if (!s || !c || !l) return;
    const measure = () => {
      const posts = [...l.children] as HTMLElement[];
      if (total === 0 || posts.length === 0) {
        setFit((f) =>
          f.count === total && f.height === null ? f : { count: total, height: null },
        );
        return;
      }
      // The card around the list (header, padding) doesn't depend on the list's height.
      const room = s.clientHeight - (c.offsetHeight - l.offsetHeight);
      let count = 0;
      let height = 0;
      for (const p of posts) {
        const bottom = p.offsetTop + p.offsetHeight;
        if (bottom > room) break;
        count++;
        height = bottom;
      }
      setFit((f) => (f.count === count && f.height === height ? f : { count, height }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(s);
    for (const p of l.children) watch.observe(p);
    return () => watch.disconnect();
  }, [total]);

  return { slot, card, list, ...fit };
}
