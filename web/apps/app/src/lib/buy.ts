// Buying from the Store. Paying happens in the browser, on PayNow's page, so after opening it
// the launcher asks Swoop now and then whether the item (or the Coins) has arrived. That goes on
// while the player moves around the launcher, and stops after a while: anything paid for later
// shows up the next time the Store or the Wardrobe opens.
import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { cloud } from "./cloud";
import {
  type CoinPack,
  type CosmeticItem,
  cosmeticQueries,
  formatCoins,
  type LockerView,
  packTotal,
} from "./cosmetics";
import { call } from "./swoop";

export type Wanted = { item: CosmeticItem } | { pack: CoinPack };

/** Commands reject with an Error, the sign-in with `{ code, message }`. */
const message = (e: unknown) => (e as { message?: string }).message ?? String(e);

const wantedId = (w: Wanted) => ("item" in w ? w.item.id : w.pack.id);

/** How often, and for how long, to ask whether it's been paid for. */
const EVERY = 5_000;
const FOR = 15 * 60_000;

/** Whether `now` has what was wanted that `before` didn't. */
export function arrived(wanted: Wanted, before: LockerView, now: LockerView): boolean {
  if (now.uuid !== before.uuid) return false;
  return "item" in wanted ? now.owned.includes(wanted.item.id) : now.coins > before.coins;
}

/** The ids being paid for in the browser. */
const waitingQuery = () =>
  queryOptions<string[]>({
    queryKey: ["cosmetics", "waiting"],
    queryFn: () => [],
    initialData: [],
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });

/** Asks until `wanted` arrives or it's been long enough. One wait per thing. */
export async function waitFor(
  client: QueryClient,
  wanted: Wanted,
  before: LockerView,
  { every = EVERY, during = FOR } = {},
): Promise<boolean> {
  const id = wantedId(wanted);
  const key = waitingQuery().queryKey;
  if (client.getQueryData(key)?.includes(id)) return false;
  client.setQueryData(key, (w = []) => [...w, id]);
  try {
    for (const end = Date.now() + during; Date.now() < end; ) {
      await new Promise((r) => setTimeout(r, every));
      // Offline for a moment: ask again next time.
      const now = await client
        .fetchQuery({ ...cosmeticQueries.locker(), staleTime: 0, retry: false })
        .catch(() => null);
      if (!now) continue;
      if (now.uuid !== before.uuid || !now.signed_in) return false;
      if (arrived(wanted, before, now)) return true;
    }
    return false;
  } finally {
    client.setQueryData(key, (w = []) => w.filter((x) => x !== id));
  }
}

/** The locker of a player signed in to Swoop, signing them in first when they aren't. */
async function signedIn(client: QueryClient): Promise<LockerView> {
  const fresh = () => client.fetchQuery({ ...cosmeticQueries.locker(), staleTime: 0 });
  const locker = await fresh();
  if (locker.signed_in) return locker;
  await cloud.signIn(locker.uuid);
  void client.invalidateQueries({ queryKey: ["cloud", "sessions"] });
  void client.invalidateQueries({ queryKey: ["friends", "me"] });
  return await fresh();
}

const failed = (e: unknown) => toast.error("Couldn't buy that", message(e));

/** Signs the player in to Swoop, which is where what they own is kept. */
export function useStoreSignIn() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => signedIn(client),
    onError: (e) => toast.error("Couldn't sign in to Swoop", message(e)),
  });
}

/** Opens the checkout for an item or a pack of Coins in the browser. */
export function useCheckout(wanted: Wanted) {
  const client = useQueryClient();
  const waiting = useQuery(waitingQuery()).data.includes(wantedId(wanted));
  const start = useMutation({
    mutationFn: async () => {
      const before = await signedIn(client);
      if ("item" in wanted && before.owned.includes(wanted.item.id)) {
        toast.success(`${wanted.item.name} is already yours`);
        return;
      }
      await call("cosmetics_checkout", {
        what: "item" in wanted ? { item: wanted.item.id } : { pack: wanted.pack.id },
      });
      void waitFor(client, wanted, before).then((ok) => {
        if (!ok) return;
        toast.success(
          "item" in wanted
            ? `${wanted.item.name} is yours`
            : `${formatCoins(packTotal(wanted.pack))} Coins added`,
          "Thanks for supporting Swoop.",
        );
      });
    },
    onError: failed,
  });
  return { start, waiting };
}

/** Buys an item with Coins. */
export function useCoins(item: CosmeticItem, onDone: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => call("cosmetics_buy", { item: item.id }),
    onSuccess: (locker) => {
      client.setQueryData(cosmeticQueries.locker().queryKey, locker);
      toast.success(`${item.name} is yours`);
    },
    onError: failed,
    onSettled: onDone,
  });
}
