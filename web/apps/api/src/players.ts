// Who a Minecraft name or UUID belongs to now, from PlayerDB: Mojang refuses its own lookups to
// Cloudflare Workers.

import { ApiError } from "./util.ts";

export const PROFILE_URL = "https://playerdb.co/api/player/minecraft/";
const UUID_RE = /^[0-9a-f]{32}$/;

/** The player called `who`, or with that UUID (32 hex digits). Null when there's nobody. */
export async function lookupPlayer(who: string): Promise<{ uuid: string; name: string } | null> {
  const down = () =>
    new ApiError(
      502,
      "lookup_unavailable",
      "Player names can't be looked up right now. Try again.",
    );
  type Answer = { code?: unknown; data?: { player?: { raw_id?: unknown; username?: unknown } } };
  let body: Answer | null;
  try {
    const res = await fetch(`${PROFILE_URL}${encodeURIComponent(who)}`, {
      headers: { "User-Agent": "minecraft-name-lookup" },
      signal: AbortSignal.timeout(10_000),
    });
    body = (await res.json()) as Answer | null;
  } catch {
    throw down();
  }
  if (body?.code === "minecraft.invalid_username") return null;
  const player = body?.data?.player;
  const uuid = typeof player?.raw_id === "string" ? player.raw_id.toLowerCase() : "";
  const name = typeof player?.username === "string" ? player.username : "";
  // The player has to be the one asked for: it's who gets what's bought.
  if (
    body?.code !== "player.found" ||
    !UUID_RE.test(uuid) ||
    !name ||
    (name.toLowerCase() !== who.toLowerCase() && uuid !== who)
  ) {
    throw down();
  }
  return { uuid, name };
}
