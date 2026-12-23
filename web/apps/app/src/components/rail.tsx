import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { Compass, House, LayoutGrid, Server, Settings, ShoppingBag } from "lucide-react";
import { type ReactNode, useState } from "react";
import { FriendsButton } from "@/components/friends/friends-button";
import { Logo, PixelArt, PlayerHead } from "@/components/pixel";
import { cn } from "@/lib/cn";
import { WARDROBE_ICON } from "@/lib/icons";
import { isMac } from "@/lib/platform";
import { queries } from "@/lib/queries";
import { settingsLink } from "@/lib/settings-link";

const item =
  "group/rail relative z-10 grid size-12 place-items-center rounded-md text-muted-foreground transition-[color,background-color,scale] duration-150 ease-[var(--ease-out)] hover:bg-raised hover:text-foreground active:scale-95 active:duration-100";
// A main destination: icon over a short label, so nothing is guessed from the icon alone.
const tile =
  "group/rail relative z-10 flex h-14 w-16 flex-col items-center justify-center gap-1 rounded-md text-muted-foreground transition-[color,background-color,scale] duration-150 ease-[var(--ease-out)] hover:bg-raised hover:text-foreground active:scale-95 active:duration-100";
// The accent block behind the current item is one element that slides (see Rail); the
// active link only changes its icon colour and drops its hover fill.
const active = "text-primary-foreground! hover:bg-transparent!";
const settingsActive =
  "bg-primary! text-primary-foreground! shadow-[0_4px_0_var(--color-brand-edge)] -translate-y-0.5";

function RailLink({
  to,
  label,
  children,
  exact,
  activeClass = active,
  onPress,
}: {
  to: string;
  label: string;
  children: ReactNode;
  exact?: boolean;
  activeClass?: string;
  onPress?: () => void;
}) {
  return (
    <Link
      to={to}
      aria-label={label}
      onPointerDown={onPress}
      className={item}
      activeProps={{ className: activeClass }}
      activeOptions={{ exact: exact ?? false, includeSearch: false }}
    >
      {children}
      <Tip>{label}</Tip>
    </Link>
  );
}

/** One of the five main places: icon and its name, always visible. */
function RailTile({
  to,
  label,
  children,
  exact,
  onPress,
}: {
  to: string;
  label: string;
  children: ReactNode;
  exact?: boolean;
  onPress?: () => void;
}) {
  return (
    <Link
      to={to}
      onPointerDown={onPress}
      className={tile}
      activeProps={{ className: active, "aria-current": "page" }}
      activeOptions={{ exact: exact ?? false, includeSearch: false }}
    >
      {children}
      <span className="font-pixel text-[0.6875rem] leading-none">{label}</span>
    </Link>
  );
}

/** A label that appears beside a rail button on hover or focus. */
function Tip({ children }: { children: ReactNode }) {
  return (
    <span className="pointer-events-none absolute left-[calc(100%+0.75rem)] z-50 rounded-sm bg-raised px-2.5 py-1.5 font-pixel text-sm whitespace-nowrap text-foreground opacity-0 shadow-[0_3px_0_var(--color-edge)] transition-[opacity,translate] duration-150 ease-out -translate-x-1 group-hover/rail:translate-x-0 group-hover/rail:opacity-100 group-focus-visible/rail:translate-x-0 group-focus-visible/rail:opacity-100">
      {children}
    </span>
  );
}

/** The rail: Play, Library, Discover, Wardrobe, Store, Host, and Settings with the player. */
export function Rail() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const routeIndex =
    path === "/"
      ? 0
      : path.startsWith("/instances")
        ? 1
        : path.startsWith("/mods")
          ? 2
          : path.startsWith("/wardrobe")
            ? 3
            : path.startsWith("/store")
              ? 4
              : path.startsWith("/host")
                ? 5
                : -1;
  // The block starts moving on press, not when the screen has changed: the screen change is
  // a view transition, which holds painting for a moment, and the slide would lose its start.
  const [pressed, setPressed] = useState<{ index: number; from: number } | null>(null);
  const index = pressed && pressed.from === routeIndex ? pressed.index : routeIndex;
  const accounts = useQuery(queries.accounts());
  const active = accounts.data?.accounts.find(
    (a) => a.name.toLowerCase() === accounts.data?.active_account?.toLowerCase(),
  );
  return (
    <nav
      aria-label="Swoop"
      data-tauri-drag-region="deep"
      className={cn(
        "relative z-30 flex w-[5.25rem] shrink-0 flex-col items-center gap-2 border-r border-rule/60 bg-sunken pb-4",
        isMac ? "pt-11" : "pt-4",
      )}
    >
      {/* The splash's bird lands here at startup (lib/splash.ts). */}
      <div data-splash-target className="mb-3 grid size-12 place-items-center">
        <Logo className="size-8 text-foreground" />
      </div>
      <div className="relative flex flex-col gap-1.5">
        {/* The current place's accent block: slides between tiles rather than jumping, so the
            eye follows where you went. Hidden (shrinks away) on screens outside this group. */}
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-0 left-0 h-14 w-16 rounded-md bg-primary shadow-[0_4px_0_var(--color-brand-edge)] transition-[transform,opacity] duration-[300ms] ease-[var(--ease-in-out)]",
            index < 0 && "opacity-0",
          )}
          style={{
            transform: `translateY(calc(${Math.max(index, 0)} * 3.875rem - 2px)) scale(${index < 0 ? 0.6 : 1})`,
          }}
        />
        <RailTile
          to="/"
          label="Play"
          exact
          onPress={() => setPressed({ index: 0, from: routeIndex })}
        >
          <House className="size-5" />
        </RailTile>
        <RailTile
          to="/instances"
          label="Library"
          onPress={() => setPressed({ index: 1, from: routeIndex })}
        >
          <LayoutGrid className="size-5" />
        </RailTile>
        <RailTile
          to="/mods"
          label="Discover"
          onPress={() => setPressed({ index: 2, from: routeIndex })}
        >
          <Compass className="size-5" />
        </RailTile>
        <RailTile
          to="/wardrobe"
          label="Wardrobe"
          onPress={() => setPressed({ index: 3, from: routeIndex })}
        >
          <PixelArt art={WARDROBE_ICON} className="size-5" />
        </RailTile>
        <RailTile
          to="/store"
          label="Store"
          onPress={() => setPressed({ index: 4, from: routeIndex })}
        >
          <ShoppingBag className="size-5" />
        </RailTile>
        <RailTile
          to="/host"
          label="Host"
          onPress={() => setPressed({ index: 5, from: routeIndex })}
        >
          <Server className="size-5" />
        </RailTile>
      </div>
      <div className="flex-1" />
      <FriendsButton className={item}>
        <Tip>Friends</Tip>
      </FriendsButton>
      <RailLink to="/settings" label="Settings" activeClass={settingsActive}>
        <Settings className="size-5" />
      </RailLink>
      <Link {...settingsLink("account")} aria-label="Account" className={cn(item, "mt-1")}>
        <PlayerHead uuid={active?.uuid} className="size-9 shadow-[0_3px_0_var(--color-edge)]" />
        <Tip>{active?.name ?? accounts.data?.offline_name ?? "Player"}</Tip>
      </Link>
    </nav>
  );
}
