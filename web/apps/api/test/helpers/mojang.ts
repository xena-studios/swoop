// A stand-in for Mojang's session server: the Worker's outgoing fetches are answered here
// (the Worker runs in the tests' isolate). `join` records what the launcher would have told
// Mojang; `hasJoined` answers from that, as Mojang does.
import { vi } from "vitest";
import { answerCurseforge } from "./curseforge.ts";
import { answerPaynow } from "./paynow.ts";

export interface Profile {
  uuid: string;
  name: string;
}

/** serverId → the profile that joined it. */
const joined = new Map<string, Profile>();
/** Every URL the Worker fetched. */
export const outbound: string[] = [];
/** Minecraft names → their profile, for the name lookup friend requests use. */
export const profiles = new Map<string, Profile>();
/** When set, Mojang answers every request with this status. */
export const mojangDown: { status: number | null } = { status: null };

/** What the launcher does with the player's access token (that token never reaches Swoop). */
export function join(serverId: string, profile: Profile): void {
  joined.set(serverId, profile);
  profiles.set(profile.name.toLowerCase(), profile);
}

export function installMojang(): void {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      typeof input === "string" ? input : input instanceof URL ? input : input.url,
    );
    outbound.push(url.toString());
    if (
      url.origin === "https://sessionserver.mojang.com" &&
      url.pathname === "/session/minecraft/hasJoined"
    ) {
      if (mojangDown.status !== null) return new Response("down", { status: mojangDown.status });
      const p = joined.get(url.searchParams.get("serverId") ?? "");
      if (!p || p.name.toLowerCase() !== (url.searchParams.get("username") ?? "").toLowerCase()) {
        return new Response(null, { status: 204 });
      }
      return Response.json({ id: p.uuid, name: p.name, properties: [] });
    }
    if (url.origin === "https://playerdb.co") {
      if (mojangDown.status !== null) return new Response("down", { status: mojangDown.status });
      const name = decodeURIComponent(url.pathname.slice("/api/player/minecraft/".length));
      const p = profiles.get(name.toLowerCase());
      if (!p) return Response.json({ code: "minecraft.invalid_username" }, { status: 400 });
      const player = { raw_id: p.uuid, username: p.name };
      return Response.json({ code: "player.found", success: true, data: { player } });
    }
    if (url.origin === "https://api.curseforge.com") return answerCurseforge(url, init);
    if (url.origin === "https://api.paynow.gg") return answerPaynow(url, init);
    throw new Error(`unexpected fetch in tests: ${url}`);
  });
}
