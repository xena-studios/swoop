# Cosmetics and the store: the contract

Swoop's cosmetics (capes, wings, pets, bodywear, hats, emotes, bundles, partner collections)
and the store that sells them. This file is the contract the site, the launcher and the mods
share. Status: **on sale**. Payments go through **PayNow** (merchant of record), live
since December 2026. Prices are in US dollars, and every item also has a price in **Swoop Coins**
(packs, with bonus Coins on the larger ones).

The first collection is the **Winter Collection**: eight capes, four pairs of wings and four sets.
It has only capes and wings because those are what the game draws. Prices sit well under other
clients': capes $2.99, wings $5.99, sets $6.99 to $11.99, everything for $24.99. Designs for later
collections wait in `assets/cosmetics/later.json`, which nothing reads.

Cosmetics only change how a player looks. They never change gameplay, and servers can turn
them off with Swoop Beacon (module id `cosmetics`).

## The catalog: `assets/cosmetics/catalog.json`

One file, copied into the site (`web/apps/site/src/data/cosmetics.json` at build) and the
launcher (bundled snapshot). The service holds the same ids (`web/apps/api/scripts/cosmetics.mjs` puts
them there, with each one's texture and PayNow product from `paynow.json`). Shape:

```jsonc
{
  "version": 1,
  "categories": [ { "id": "capes", "name": "Capes", "blurb": "..." } ],   // only the ones with items: capes, wings, bundles
  "partners":   [ { "id": "...", "name": "...", "bio": "..." } ],
  "coinPacks":  [ { "id": "coins-1000", "coins": 1000, "bonus": 0, "priceUsd": 9.99 } ],
  "items": [
    {
      "id": "cape-aurora",                 // stable, kebab-case, unique
      "name": "Aurora",
      "category": "capes",
      "priceUsd": 2.99,
      "coins": 299,
      "partner": null,                  // a partner id for partner collections
      "tags": ["animated"],             // free-form filters: animated, chroma, winter, ...
      "icon": "icons/cape-aurora.png",  // 96x96 pixel-art icon (32x32 for Coins), relative to assets/cosmetics/
      "texture": "textures/capes/cape-aurora.png",   // capes: Minecraft's layout; wings: see below
      "items": []                       // bundles only: the item ids inside
    }
  ]
}
```

- `icon` is drawn for every item (the Store and the Wardrobe show it). `texture` exists for the
  kinds the game renders so far: capes (Minecraft's 64x32 cape layout, or a larger multiple of it)
  and wings (2:1: the left half is the left wing's outside, the right half its inside; the right
  wing mirrors the left). Ours are pixel art at four texels to a model pixel: capes 256x128, wings
  128x64, painted by `assets/cosmetics/winter.mjs` and laid out by `art.mjs`. A picture works too:
  any PNG in the same layout up to 1024x512 (46 KiB for the service), with no change to the game,
  the launcher or the service.
- The website's item pages and the launcher show capes and wings on a player in 3D. The wings are
  `web/packages/wings3d`, a copy of the game's shape and pose (`WingMesh`, `WingFlap`).
- `partners` is empty: there are no partner collections for now, and the site has no pages for
  them. The launcher shows its partner sections only when the catalog lists some. No creator,
  brand or logo appears until there's a deal.

## What the game wears: `<game dir>/swoop/cosmetics.json`

The launcher writes this into the instance's game directory before every launch, and copies the
textures it names next to it:

```jsonc
{
  "version": 1,
  "player": "<uuid without dashes>",
  "equipped": { "cape": "cape-alabaster", "wings": "wings-feather" },   // by slot; absent = none
  "textures": { "cape-alabaster": "cosmetics/cape-alabaster.png", "wings-feather": "cosmetics/wings-feather.png" }
}
```

Slots: `cape`, `wings`, `pet`, `body`, `hat`, `emote` (emotes are played, not worn). The mod
reads the file at start and when the launcher touches it, renders what's equipped on the local
player and leaves anything it doesn't know. Other players' cosmetics come from the service's
public lookup (by UUID), with the same ids ([core-social.md](core-social.md)). What a player
wears is public: anyone can ask for it by UUID.

Where `equipped` comes from: a Microsoft account signed in to Swoop wears what the service
says (synced before each launch, the last copy when offline); offline players and accounts not
signed in wear nothing. Textures come from the build's bundle, or for items
only the service has, from the service (checked against their hash).

## The service

Ownership and equipped items live on Swoop's API, keyed by Minecraft UUID and checked
like the skin gallery's ([swoop-api.md](swoop-api.md), "Cosmetics").
The service opens a PayNow checkout for a signed-in player (or, from the website, for a Minecraft
name) and grants the item when PayNow's
signed webhook says that checkout was paid; a refund or a lost chargeback takes it back
([swoop-api.md](swoop-api.md), "Buying"). Admins can grant items for events and plans.

What keeps it honest:

- Who owns what is only ever decided on the service. Equipping checks it there, and other players'
  games ask the service, so an edited file or a modified launcher changes nothing for anyone else.
  On your own screen a client can draw whatever it's told to; no client can prevent that.
- Only a checkout the service opened, for a real Minecraft account, can grant anything.
- The price is PayNow's. Nothing a player sends sets it.
- While the store is in PayNow's test mode, an order gives players nothing.
- Coins are a ledger on the service, spent and granted in one transaction
  ([swoop-api.md](swoop-api.md), "Coins").
- Deleting a Swoop account deletes what it owns, bought items too ([swoop-api.md](swoop-api.md),
  "Deleting an account").

## Buying in the launcher

Buying needs a Microsoft account. **Buy** signs it in to Swoop if it isn't yet, opens PayNow's
checkout in the browser (the launcher opens only `https` pages on `paynow.gg`), and then asks the
service every five seconds, for up to 15 minutes, whether the item or the Coins have arrived. A
payment that clears later shows up the next time the Store or the Wardrobe opens. **Use Coins**
asks first, then buys on the service. The code is `web/apps/app/src/lib/buy.ts`,
`crates/swoop-desktop/src/cosmetics.rs` and `Cloud::checkout` in `swoop-core`.

## In game (the mod)

What the Swoop mod draws today, from `<game dir>/swoop/cosmetics.json` (shared reading code in
`mods/swoop-common`, `com.swoopclient.common.cosmetics`). On the legacy versions, cosmetics and
the offline skin are part of Swoop Core (`mc.cosmetics`), so a player who adds only Swoop Core
to a modpack still wears them:

- **Where:** 1.8.9 (Legacy Fabric and Forge; the same jars cover 1.8.2 to 1.8.9), 1.7.10 (Legacy
  Fabric and Forge: 1.7.10 has no "Cape" skin-part toggle and no feature layers, so the wings are
  drawn after the player's own extras) and every modern node, 1.13.2 to 26.4.1 on Fabric, Legacy
  Fabric (1.13.2), Quilt, NeoForge and Forge. On modern versions they're part of Swoop Core too,
  so a modpack with Core alone shows them.
- **Who:** your own player, everywhere it's drawn (third person, the inventory), and other
  players from the service's lookup where a version has hook 3 of
  [core-social.md](core-social.md) (every legacy version, 1.7.10 to 1.12.2, on both loaders);
  the version-independent client is `com.swoopclient.common.cosmetics.RemoteCosmetics`.
- **Cape:** the equipped cape's texture replaces the player's own (vanilla, or OptiFine's on Forge
  1.8.9). The game's own cape layer draws it, so the model, the physics, the "Cape" skin-part
  toggle and an elytra (which wears the cape's texture, as in vanilla) all stay as they are.
- **Wings:** two flat, cut-out slabs with thickness (0.75 px), 16 x 16 model pixels each, hinged
  just below the shoulders and posed with the body, with the player's light and hurt tint. The
  outside texture is drawn as seen from behind the player, so its root (the edge at the spine) is
  the right-hand column of the outside square and the tip the left; the inside square is seen from
  the front, its root on the left. A slow beat at rest, faster and wider when sprinting or flying,
  folded back along the body while sneaking. Hidden with an elytra on, while invisible, and while
  flying if "Show wings while flying" is off.
- **Textures:** 64 x 32, or a larger 2:1 multiple of it (HD). Texture paths must stay inside the
  `swoop` folder (no absolute paths or `..`); anything else is skipped.
- **Reload:** read at start, then looked at once a second and when a screen opens (the JSON and
  the textures it names); a change is picked up without restarting.
- **Settings:** the Cosmetics module (Visual): "Show my cosmetics", "Show wings while flying".
- **Servers:** Swoop Beacon's policy can turn it off with the module id `cosmetics`.
- **Checks:** `SWOOP_COSMETICS_SHOTS=1` (1.8.9, a flat singleplayer world) and
  `SWOOP_MODERN_SHOTS=cosmetics:<host:port>` (modern) wear the test cape and wings from
  `mods/swoop-common/src/test/resources/cosmetics/` (drawn by
  `mods/swoop-1.8.9/tools/cosmetic_fixtures.py`), rewrite `cosmetics.json` between shots and
  capture the back and side views. The launcher puts them in the game folder: started with
  `SWOOP_TEST_COSMETICS=<folder>` (`swoop-cli` or the app), it writes `cosmetics.json` from
  that folder's `cosmetics.json` (its `equipped`, for the launching account) and copies each
  item's `<id>.png`, in place of the locker. Without it, a launch clears textures of items that
  aren't worn, so test textures copied in by hand were gone again. `scripts/modern-shots.sh` sets
  it for the `cosmetics` and `core` walks; set it yourself for `SWOOP_COSMETICS_SHOTS` and
  `SWOOP_CORE_SHOTS` (legacy versions).
