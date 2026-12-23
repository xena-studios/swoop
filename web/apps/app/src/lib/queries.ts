// Every read the screens make, as TanStack Query options, so each piece of state has one
// key and one place it's fetched. `live.ts` keeps them fresh from the app's events.
import { QueryClient, queryOptions } from "@tanstack/react-query";
import { call, type LoaderId } from "./swoop";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Events and mutations invalidate what changed; nothing polls.
      staleTime: Number.POSITIVE_INFINITY,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const queries = {
  instances: () => queryOptions({ queryKey: ["instances"], queryFn: () => call("list_instances") }),
  versions: () =>
    queryOptions({
      queryKey: ["versions"],
      queryFn: () => call("game_versions"),
      staleTime: 30 * 60_000,
    }),
  /** The mod loaders (and their versions) that can run a game version. */
  loaderChoices: (game: string) =>
    queryOptions({
      queryKey: ["loader-choices", game],
      queryFn: () => call("loader_choices", { game }),
      staleTime: 30 * 60_000,
    }),
  /** The game versions a loader has builds for. */
  loaderGames: (loader: LoaderId) =>
    queryOptions({
      queryKey: ["loader-games", loader],
      queryFn: () => call("loader_games", { loader }),
      staleTime: 30 * 60_000,
    }),
  accounts: () => queryOptions({ queryKey: ["accounts"], queryFn: () => call("accounts") }),
  discord: () => queryOptions({ queryKey: ["discord"], queryFn: () => call("discord_settings") }),
  recentServers: () =>
    queryOptions({ queryKey: ["recent-servers"], queryFn: () => call("recent_servers") }),
  /** A server's players and latency; refreshed every half minute while on screen. */
  ping: (address: string) =>
    queryOptions({
      queryKey: ["ping", address.toLowerCase()],
      queryFn: () => call("ping_server", { address }),
      staleTime: 30_000,
      refetchInterval: 30_000,
      retry: false,
    }),
  modpacks: (query: string) =>
    queryOptions({
      queryKey: ["modpacks", query],
      queryFn: () => call("modrinth_search", { query }),
      staleTime: 5 * 60_000,
    }),
  packVersions: (project: string) =>
    queryOptions({
      queryKey: ["pack-versions", project],
      queryFn: () => call("modrinth_pack_versions", { project }),
      staleTime: 5 * 60_000,
    }),
};
