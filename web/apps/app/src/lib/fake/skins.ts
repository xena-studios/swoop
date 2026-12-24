// The Wardrobe's commands in a plain browser (`pnpm app`): an in-memory library of skins
// drawn here (original test art, not Mojang's), an offline player by default, and a signed-in
// player with two capes when the URL has `msa` (`?fake&msa`).
import type { AccountSkin, CapeView, Library, SkinEntry, Variant } from "../skins";

type Paint = (put: (x0: number, y0: number, x1: number, y1: number, c: string) => void) => void;

function draw(paint: Paint, w = 64, h = 64): string {
  if (typeof document === "undefined") return "";
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) return "";
  paint((x0, y0, x1, y1, color) => {
    g.fillStyle = color;
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
  });
  return c.toDataURL("image/png");
}

/** A character: skin tone, hair, top, trousers, and an outer layer in `accent`. Also used for
 *  the stand-in community gallery (lib/cloud.ts). */
export function character(
  skin: string,
  hair: string,
  top: string,
  legs: string,
  accent: string,
  dark: string,
) {
  return draw((put) => {
    put(0, 0, 32, 16, skin);
    put(8, 0, 16, 8, hair);
    put(0, 8, 32, 10, hair);
    put(9, 12, 11, 13, "#f2f2f2");
    put(13, 12, 15, 13, "#f2f2f2");
    put(10, 12, 11, 13, "#1f3a66");
    put(14, 12, 15, 13, "#1f3a66");
    put(16, 16, 40, 32, top);
    put(40, 16, 56, 32, skin);
    put(32, 48, 48, 64, skin);
    put(0, 16, 16, 32, legs);
    put(16, 48, 32, 64, legs);
    put(0, 29, 16, 32, "#1a1a1a");
    put(16, 61, 32, 64, "#1a1a1a");
    // Outer layer: beanie band and top, open jacket, sleeves with cuffs, boot cuffs.
    put(40, 0, 56, 8, accent);
    put(32, 8, 64, 11, dark);
    put(16, 32, 40, 48, accent);
    put(23, 36, 25, 48, "rgba(0,0,0,0)");
    put(40, 32, 56, 44, accent);
    put(40, 44, 56, 48, dark);
    put(48, 48, 64, 60, accent);
    put(48, 60, 64, 64, dark);
    put(0, 44, 16, 48, "#6b4a2b");
    put(0, 60, 16, 64, "#6b4a2b");
  });
}

function cape(color: string, edge: string) {
  return draw(
    (put) => {
      put(0, 0, 22, 17, edge);
      put(1, 1, 11, 17, color);
      put(12, 1, 22, 17, color);
      put(5, 6, 7, 10, edge);
    },
    64,
    32,
  );
}

const images = new Map<string, string>();
let library: Library | null = null;

function seed(): Library {
  const now = Math.floor(Date.now() / 1000);
  const entries: [string, string, Variant, string][] = [
    [
      "swoop",
      "Orange hoodie",
      "classic",
      character("#d9a066", "#3b2414", "#2b2b2b", "#2f4a7a", "#f5a524", "#c97f0e"),
    ],
    [
      "sky",
      "Sky runner",
      "slim",
      character("#f0c8a0", "#b5651d", "#e8e8e8", "#3a3a3a", "#4aa3df", "#1f6fa8"),
    ],
    [
      "moss",
      "Moss",
      "classic",
      character("#8d5a3b", "#1b1b1b", "#3e5a2f", "#4b3621", "#6aa84f", "#38761d"),
    ],
  ];
  const skins: SkinEntry[] = entries.map(([id, name, variant, png], i) => {
    images.set(id, png);
    return { id, name, variant, source: "file", created: now - i * 3600, updated: now - i * 3600 };
  });
  return { skins, selected: null };
}

function lib(): Library {
  if (!library) library = seed();
  return library;
}

const msa = () => typeof location !== "undefined" && /[?&]msa\b/.test(location.href);
let capes: CapeView[] | null = null;

function accountCapes(): CapeView[] {
  if (!capes)
    capes = [
      { id: "c-1", name: "Migrator", image: cape("#4aa3df", "#1f6fa8"), active: true },
      { id: "c-2", name: "Anniversary", image: cape("#f5a524", "#8a5a10"), active: false },
    ];
  return capes;
}

function account(): AccountSkin {
  const l = lib();
  const selected = l.skins.find((s) => s.id === l.selected) ?? l.skins[0];
  if (msa())
    return {
      kind: "msa",
      name: "SwoopPlayer",
      uuid: "069a79f444e94726a5befca90e38aaf5",
      skin: images.get(selected?.id ?? "swoop") ?? null,
      variant: selected?.variant ?? "classic",
      capes: accountCapes(),
      error: null,
    };
  return {
    kind: "offline",
    name: "Player",
    uuid: "f84c6a790a4e3e0e9d1c4d8a0e1b3b8f",
    skin: images.get(l.selected ?? "swoop") ?? null,
    variant: l.skins.find((s) => s.id === l.selected)?.variant ?? "classic",
    capes: [],
    error: null,
  };
}

function bytesToUrl(bytes: Iterable<number>): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return `data:image/png;base64,${btoa(s)}`;
}

const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));

export async function skinsFake(command: string, args: Record<string, unknown>): Promise<unknown> {
  await wait();
  const l = lib();
  const now = Math.floor(Date.now() / 1000);
  switch (command) {
    case "skins_list":
      return structuredClone(l);
    case "skins_image": {
      const img = images.get(String(args.id));
      if (!img) throw new Error("That skin's image is missing");
      return img;
    }
    case "skins_add_bytes":
    case "skins_add_username": {
      const id = `s${now}${Math.floor(Math.random() * 1000)}`;
      const fromName = command === "skins_add_username";
      if (fromName && String(args.username).toLowerCase() === "nobody")
        throw new Error(`No Minecraft player is called ${args.username}`);
      images.set(
        id,
        fromName
          ? character("#c68642", "#222", "#7b1fa2", "#263238", "#ab47bc", "#6a1b9a")
          : bytesToUrl(args.bytes as Iterable<number>),
      );
      const entry: SkinEntry = {
        id,
        name: fromName ? String(args.username) : String(args.name ?? "Skin"),
        variant: (args.variant as Variant | null) ?? "classic",
        source: fromName ? "username" : String(args.source ?? "file"),
        created: now,
        updated: now,
      };
      l.skins.unshift(entry);
      return entry;
    }
    case "skins_add_path":
      throw new Error("Drag and drop needs the desktop app");
    case "skins_lookup": {
      const name = String(args.username ?? "").trim();
      if (name.toLowerCase() === "nobody") throw new Error(`No Minecraft player is called ${name}`);
      return {
        name,
        variant: "classic",
        skin: character("#c68642", "#222", "#7b1fa2", "#263238", "#ab47bc", "#6a1b9a"),
      };
    }
    case "skins_template":
      // Stand-ins drawn here: Mojang's own Steve and Alex are only fetched by the desktop app.
      return args.variant === "slim"
        ? character("#f0c8a0", "#c46a1f", "#5d8a3a", "#7a5a3a", "rgba(0,0,0,0)", "rgba(0,0,0,0)")
        : character("#c08a64", "#3b2414", "#2fa3a3", "#3a3f9e", "rgba(0,0,0,0)", "rgba(0,0,0,0)");
    case "skins_update": {
      const s = l.skins.find((x) => x.id === args.id);
      if (!s) throw new Error("That skin isn't in your library");
      if (typeof args.name === "string") s.name = args.name.trim() || "Skin";
      if (args.variant) s.variant = args.variant as Variant;
      if (args.bytes != null) images.set(s.id, bytesToUrl(args.bytes as Iterable<number>));
      s.updated = now;
      return { ...s };
    }
    case "skins_delete":
      l.skins = l.skins.filter((s) => s.id !== args.id);
      if (l.selected === args.id) l.selected = null;
      return null;
    case "skins_select":
      l.selected = (args.id as string | null) ?? null;
      return null;
    case "skins_account":
      return account();
    case "skins_apply":
      if (msa()) return "account";
      l.selected = String(args.id);
      return "offline";
    case "skins_reset":
      l.selected = null;
      return null;
    case "skins_set_cape":
      if (!msa()) throw new Error("Sign in with Microsoft to wear a cape");
      for (const c of accountCapes()) c.active = c.id === args.cape;
      return null;
    default:
      throw new Error(`fake: unknown command ${command}`);
  }
}
