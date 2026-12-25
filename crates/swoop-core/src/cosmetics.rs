//! Cosmetics (docs/cosmetics.md): the catalog, the local sample locker (owned items, Coins,
//! what each Minecraft account has equipped), and `<game dir>/swoop/cosmetics.json`, the file
//! the mod reads to dress the local player.
//!
//! Nothing is for sale yet. Ownership and Coins live on Swoop's service later; until then the
//! locker is a local file, `$SWOOP_HOME/cosmetics/locker.json`, seeded with a few sample items
//! so there is something to equip. Buying is the service's (`POST /v1/me/checkout`).

use crate::{Account, Dirs};
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

mod bundle {
    include!(concat!(env!("OUT_DIR"), "/cosmetics_bundle.rs"));
}

// ---------- The catalog ----------

/// `assets/cosmetics/catalog.json`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Catalog {
    pub version: u32,
    /// Sample data: nothing in it is for sale.
    pub sample: bool,
    pub categories: Vec<Category>,
    pub partners: Vec<Partner>,
    pub coin_packs: Vec<CoinPack>,
    pub items: Vec<Item>,
}

impl Default for Catalog {
    fn default() -> Self {
        Catalog {
            version: 1,
            sample: true,
            categories: Vec::new(),
            partners: Vec::new(),
            coin_packs: Vec::new(),
            items: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub blurb: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Partner {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub bio: String,
    #[serde(default)]
    pub sample: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoinPack {
    pub id: String,
    pub coins: u64,
    #[serde(default)]
    pub bonus: u64,
    pub price_usd: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub id: String,
    pub name: String,
    pub category: String,
    pub price_usd: f64,
    pub coins: u64,
    #[serde(default)]
    pub partner: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    /// Relative to assets/cosmetics/.
    #[serde(default)]
    pub icon: String,
    /// Relative to assets/cosmetics/; only for what the game renders (capes, wings).
    #[serde(default)]
    pub texture: Option<String>,
    /// Bundles only: the item ids inside.
    #[serde(default)]
    pub items: Vec<String>,
    /// Fields this launcher doesn't know yet, passed through to the app untouched.
    #[serde(flatten)]
    pub extra: BTreeMap<String, serde_json::Value>,
}

impl Item {
    pub fn slot(&self) -> Option<Slot> {
        Slot::for_category(&self.category)
    }
}

impl Catalog {
    pub fn parse(json: &str) -> Result<Self> {
        serde_json::from_str(json).context("reading the cosmetics catalog")
    }

    pub fn item(&self, id: &str) -> Option<&Item> {
        self.items.iter().find(|i| i.id == id)
    }
}

/// The catalog this build carries (assets/cosmetics/catalog.json at build time); empty when
/// the build had none or it doesn't parse.
pub fn bundled() -> Catalog {
    if bundle::CATALOG.trim().is_empty() {
        return Catalog::default();
    }
    Catalog::parse(bundle::CATALOG).unwrap_or_default()
}

/// Where the game wears an item. Bundles have none: they hand out the items inside.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Slot {
    Cape,
    Wings,
    Pet,
    Body,
    Hat,
    /// Played, not worn.
    Emote,
}

impl Slot {
    pub fn for_category(category: &str) -> Option<Slot> {
        Some(match category {
            "capes" => Slot::Cape,
            "wings" => Slot::Wings,
            "pets" => Slot::Pet,
            "bodywear" => Slot::Body,
            "hats" => Slot::Hat,
            "emotes" => Slot::Emote,
            _ => return None,
        })
    }
}

/// Item ids become file names; the contract says kebab-case.
fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// A Minecraft UUID as the contract writes it: 32 lowercase hex digits, no dashes.
pub fn player_key(uuid: &str) -> Result<String> {
    let key: String = uuid
        .chars()
        .filter(|c| *c != '-')
        .collect::<String>()
        .to_ascii_lowercase();
    if key.len() != 32 || !key.chars().all(|c| c.is_ascii_hexdigit()) {
        bail!("That isn't a Minecraft UUID: {uuid}");
    }
    Ok(key)
}

// ---------- The locker ----------

/// Coins a sample locker starts with.
pub const SAMPLE_COINS: u64 = 1250;

/// What the player owns and wears. Local and sample-only until the service exists.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Locker {
    /// Made up for the preview, not bought.
    pub sample: bool,
    pub coins: u64,
    /// Item ids, bundles included (a bundle owns what's inside it).
    pub owned: Vec<String>,
    /// Player UUID (no dashes) → slot → item id.
    pub equipped: BTreeMap<String, BTreeMap<Slot, String>>,
}

fn locker_path(dirs: &Dirs) -> PathBuf {
    dirs.root.join("cosmetics").join("locker.json")
}

/// A few items to try on, one of each kind the game draws first: the first cape, wings, hat
/// and pet in the catalog that aren't from a partner.
pub fn sample_owned(catalog: &Catalog) -> Vec<String> {
    let mut out = Vec::new();
    for category in ["capes", "wings", "hats", "pets"] {
        let mut own = catalog
            .items
            .iter()
            .filter(|i| i.category == category && i.partner.is_none());
        if let Some(item) = own.next() {
            out.push(item.id.clone());
        }
        // Two capes, so the locker has a choice to make.
        if category == "capes"
            && let Some(item) = own.next()
        {
            out.push(item.id.clone());
        }
    }
    out
}

impl Locker {
    pub fn sample(catalog: &Catalog) -> Self {
        Locker {
            sample: true,
            coins: SAMPLE_COINS,
            owned: sample_owned(catalog),
            equipped: BTreeMap::new(),
        }
    }

    /// The saved locker, or a sample one while the catalog is a preview. Once things are sold,
    /// only the service says who owns what: nobody owns anything here. A sample locker whose items are all gone from a
    /// non-empty catalog (the catalog was replaced) is seeded again.
    pub fn load(dirs: &Dirs, catalog: &Catalog) -> Self {
        if !catalog.sample {
            return Locker::default();
        }
        let saved: Option<Locker> = std::fs::read(locker_path(dirs))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok());
        match saved {
            Some(l)
                if l.sample
                    && !catalog.items.is_empty()
                    && !l.owned.iter().any(|id| catalog.item(id).is_some()) =>
            {
                Locker {
                    owned: sample_owned(catalog),
                    ..l
                }
            }
            Some(l) => l,
            None => Locker::sample(catalog),
        }
    }

    pub fn save(&self, dirs: &Dirs) -> Result<()> {
        crate::net::write_atomic(&locker_path(dirs), &serde_json::to_vec_pretty(self)?)
    }

    /// Whether `id` is owned, directly or through a bundle.
    pub fn owns(&self, catalog: &Catalog, id: &str) -> bool {
        self.owned.iter().any(|o| {
            o == id
                || catalog
                    .item(o)
                    .is_some_and(|b| b.items.iter().any(|inner| inner == id))
        })
    }

    /// Every owned item that's in the catalog, bundles opened up, in catalog order.
    pub fn owned_items<'a>(&self, catalog: &'a Catalog) -> Vec<&'a Item> {
        catalog
            .items
            .iter()
            .filter(|i| self.owns(catalog, &i.id))
            .collect()
    }

    /// What `player` wears, without anything no longer in the catalog, owned, or in that slot.
    pub fn equipped_for(&self, catalog: &Catalog, player: &str) -> BTreeMap<Slot, String> {
        let Ok(key) = player_key(player) else {
            return BTreeMap::new();
        };
        self.equipped
            .get(&key)
            .map(|slots| {
                slots
                    .iter()
                    .filter(|(slot, id)| {
                        catalog.item(id).is_some_and(|i| i.slot() == Some(**slot))
                            && self.owns(catalog, id)
                    })
                    .map(|(s, id)| (*s, id.clone()))
                    .collect()
            })
            .unwrap_or_default()
    }

    /// Wear an owned item in its slot, replacing what was there.
    pub fn equip(&mut self, catalog: &Catalog, player: &str, id: &str) -> Result<Slot> {
        let key = player_key(player)?;
        let item = catalog
            .item(id)
            .with_context(|| format!("There's no cosmetic called {id}"))?;
        let slot = item
            .slot()
            .with_context(|| format!("{} isn't something you wear", item.name))?;
        if !self.owns(catalog, id) {
            bail!("You don't own {} yet", item.name);
        }
        self.equipped
            .entry(key)
            .or_default()
            .insert(slot, id.to_string());
        Ok(slot)
    }

    /// Take off whatever is in `slot`.
    pub fn unequip(&mut self, player: &str, slot: Slot) -> Result<()> {
        let key = player_key(player)?;
        if let Some(slots) = self.equipped.get_mut(&key) {
            slots.remove(&slot);
            if slots.is_empty() {
                self.equipped.remove(&key);
            }
        }
        Ok(())
    }
}

// ---------- What the game wears ----------

/// Where texture files come from: the build's bundle, or a folder laid out like
/// assets/cosmetics (tests, a dev checkout).
pub trait Textures {
    /// `path` is relative to assets/cosmetics, as the catalog names it.
    fn read(&self, path: &str) -> Option<Vec<u8>>;
}

/// The textures this build carries.
pub struct Bundled;

impl Textures for Bundled {
    fn read(&self, path: &str) -> Option<Vec<u8>> {
        bundle::TEXTURES
            .iter()
            .find(|(p, _)| *p == path)
            .map(|(_, b)| b.to_vec())
    }
}

/// A folder laid out like assets/cosmetics.
pub struct Folder(pub PathBuf);

impl Textures for Folder {
    fn read(&self, path: &str) -> Option<Vec<u8>> {
        let rel = Path::new(path);
        // Only plain relative paths inside the folder.
        if rel
            .components()
            .any(|c| !matches!(c, std::path::Component::Normal(_)))
        {
            return None;
        }
        std::fs::read(self.0.join(rel)).ok()
    }
}

/// `<game dir>/swoop/cosmetics.json`, as docs/cosmetics.md defines it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GameFile {
    pub version: u32,
    /// UUID without dashes.
    pub player: String,
    pub equipped: BTreeMap<Slot, String>,
    /// Item id → its texture, relative to the `swoop` folder.
    pub textures: BTreeMap<String, String>,
}

/// The texture of an item that has one, as a PNG.
pub fn texture(catalog: &Catalog, textures: &dyn Textures, id: &str) -> Option<Vec<u8>> {
    let path = catalog.item(id)?.texture.as_deref()?;
    textures.read(path)
}

/// Writes `<game_dir>/swoop/cosmetics.json` for `account` and copies the equipped items'
/// textures into `<game_dir>/swoop/cosmetics/`. Textures of items no longer worn are removed;
/// anything else in the folder is left alone. An equipped item whose texture this build
/// doesn't have is still listed as equipped, just without a texture.
pub fn write_game_file(
    game_dir: &Path,
    account: &Account,
    catalog: &Catalog,
    locker: &Locker,
    textures: &dyn Textures,
) -> Result<GameFile> {
    let player = player_key(&account.uuid)?;
    let equipped = locker.equipped_for(catalog, &player);
    write_equipped(game_dir, &player, equipped, &|id| {
        texture(catalog, textures, id)
    })
}

/// The game file for what `player` wears, with `texture_of` giving each item's PNG.
fn write_equipped(
    game_dir: &Path,
    player: &str,
    equipped: BTreeMap<Slot, String>,
    texture_of: &dyn Fn(&str) -> Option<Vec<u8>>,
) -> Result<GameFile> {
    let dir = game_dir.join("swoop");
    let tex_dir = dir.join("cosmetics");
    let mut files = BTreeMap::new();
    for id in equipped.values() {
        if !valid_id(id) {
            continue;
        }
        if let Some(png) = texture_of(id) {
            crate::net::write_atomic(&tex_dir.join(format!("{id}.png")), &png)
                .with_context(|| format!("copying the texture of {id}"))?;
            files.insert(id.clone(), format!("cosmetics/{id}.png"));
        }
    }
    // Textures from earlier launches that aren't worn now.
    if let Ok(entries) = std::fs::read_dir(&tex_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if let Some(id) = name.strip_suffix(".png")
                && valid_id(id)
                && !files.contains_key(id)
            {
                let _ = std::fs::remove_file(entry.path());
            }
        }
    }

    let file = GameFile {
        version: 1,
        player: player.to_string(),
        equipped,
        textures: files,
    };
    crate::net::write_atomic(
        &dir.join("cosmetics.json"),
        &serde_json::to_vec_pretty(&file)?,
    )
    .context("writing swoop/cosmetics.json")?;
    Ok(file)
}

/// Before a launch: the current file for `account`. A Microsoft account signed in to Swoop
/// wears what the service says (as last synced, see [`sync`]); anyone else, or an account
/// never synced, wears the local sample locker.
///
/// For the in-game checks, `SWOOP_TEST_COSMETICS` names a folder of test cosmetics instead
/// (see [`write_test_folder`]).
pub fn write_for_launch(dirs: &Dirs, game_dir: &Path, account: &Account) -> Result<GameFile> {
    if let Some(folder) = std::env::var_os("SWOOP_TEST_COSMETICS").filter(|f| !f.is_empty()) {
        return write_test_folder(game_dir, account, Path::new(&folder));
    }
    let catalog = bundled();
    if let Some(remote) = Remote::for_account(dirs, account) {
        let player = player_key(&account.uuid)?;
        let equipped = remote.wearable(&catalog);
        return write_equipped(game_dir, &player, equipped, &|id| {
            texture(&catalog, &Bundled, id).or_else(|| remote.cached_texture(dirs, id))
        });
    }
    let locker = Locker::load(dirs, &catalog);
    write_game_file(game_dir, account, &catalog, &locker, &Bundled)
}

/// The game file for test cosmetics that aren't in the catalog: `folder` holds a
/// `cosmetics.json` whose `equipped` is worn, and each item's texture as `<id>.png`
/// (mods/swoop-common/src/test/resources/cosmetics). The in-game walks wear these; because
/// they're equipped, the launch keeps their textures instead of clearing them as stale.
pub fn write_test_folder(game_dir: &Path, account: &Account, folder: &Path) -> Result<GameFile> {
    let path = folder.join("cosmetics.json");
    let test: GameFile = serde_json::from_slice(
        &std::fs::read(&path).with_context(|| format!("reading {}", path.display()))?,
    )
    .with_context(|| format!("reading {}", path.display()))?;
    let player = player_key(&account.uuid)?;
    write_equipped(game_dir, &player, test.equipped, &|id| {
        Folder(folder.to_path_buf()).read(&format!("{id}.png"))
    })
}

// ---------- The service ----------

/// Something the service says the player owns.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Owned {
    pub id: String,
    /// "admin", "event", "plan" or "paynow".
    pub source: String,
    /// Unix seconds.
    pub granted: u64,
}

/// `GET /v1/me/cosmetics`.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct MyCosmetics {
    pub owned: Vec<Owned>,
    pub equipped: BTreeMap<Slot, String>,
}

/// An item as the service describes it (`GET /v1/cosmetics`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ServiceItem {
    pub id: String,
    /// A slot, or "bundle".
    pub kind: String,
    pub name: String,
    #[serde(default)]
    pub texture: Option<String>,
}

/// What the service last said a signed-in account owns and wears, kept in
/// `$SWOOP_HOME/cosmetics/remote/<uuid>.json` so launches work offline.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Remote {
    pub mine: MyCosmetics,
    /// Item id → its texture's address on the service.
    pub textures: BTreeMap<String, String>,
    /// Unix seconds.
    pub synced: u64,
}

fn remote_path(dirs: &Dirs, uuid: &str) -> Option<PathBuf> {
    let key = player_key(uuid).ok()?;
    Some(
        dirs.root
            .join("cosmetics")
            .join("remote")
            .join(format!("{key}.json")),
    )
}

fn asset_dir(dirs: &Dirs) -> PathBuf {
    dirs.root.join("cosmetics").join("assets")
}

/// The SHA-256 a texture address names (`…/<64 lowercase hex>.png`).
fn asset_hash(url: &str) -> Option<&str> {
    let file = url.rsplit('/').next()?;
    let hash = file.strip_suffix(".png")?;
    (hash.len() == 64
        && hash
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)))
    .then_some(hash)
}

fn sha256_hex(bytes: &[u8]) -> String {
    use sha2::Digest;
    hex::encode(sha2::Sha256::digest(bytes))
}

impl Remote {
    pub fn load(dirs: &Dirs, uuid: &str) -> Option<Remote> {
        let bytes = std::fs::read(remote_path(dirs, uuid)?).ok()?;
        serde_json::from_slice(&bytes).ok()
    }

    pub fn save(&self, dirs: &Dirs, uuid: &str) -> Result<()> {
        let path = remote_path(dirs, uuid).context("not a Minecraft UUID")?;
        crate::net::write_atomic(&path, &serde_json::to_vec_pretty(self)?)
    }

    /// Drops the local copy, when the account it came from is deleted.
    pub fn forget(dirs: &Dirs, uuid: &str) {
        if let Some(path) = remote_path(dirs, uuid) {
            let _ = std::fs::remove_file(path);
        }
    }

    /// The synced state for `account`, when it's a Microsoft account with a Swoop session
    /// (read from cloud.json, without touching the keychain).
    pub fn for_account(dirs: &Dirs, account: &Account) -> Option<Remote> {
        if account.user_type != "msa" {
            return None;
        }
        let sessions =
            crate::cloud::SessionStore::load_from(&crate::cloud::SessionStore::path(dirs)).ok()?;
        sessions.get(&account.uuid, crate::cloud::unix_now())?;
        Remote::load(dirs, &account.uuid)
    }

    /// Owned ids, as the Locker lists them.
    pub fn owned_ids(&self) -> Vec<String> {
        self.mine.owned.iter().map(|o| o.id.clone()).collect()
    }

    /// What's equipped, without items in a slot the catalog disagrees with. Items the bundled
    /// catalog doesn't know are kept (the service may be newer than this build).
    pub fn wearable(&self, catalog: &Catalog) -> BTreeMap<Slot, String> {
        self.mine
            .equipped
            .iter()
            .filter(|(slot, id)| {
                valid_id(id) && catalog.item(id).is_none_or(|i| i.slot() == Some(**slot))
            })
            .map(|(s, id)| (*s, id.clone()))
            .collect()
    }

    /// An item's texture from the download cache, checked against its hash.
    pub fn cached_texture(&self, dirs: &Dirs, id: &str) -> Option<Vec<u8>> {
        let hash = asset_hash(self.textures.get(id)?)?;
        let bytes = std::fs::read(asset_dir(dirs).join(format!("{hash}.png"))).ok()?;
        (sha256_hex(&bytes) == hash).then_some(bytes)
    }
}

/// Textures bigger than this aren't fetched.
const MAX_TEXTURE: usize = 512 * 1024;

#[derive(Deserialize)]
struct EquippedAnswer {
    equipped: BTreeMap<Slot, String>,
}

#[derive(Deserialize)]
struct BadgeAnswer {
    #[serde(rename = "showBadge")]
    show_badge: bool,
}

impl crate::cloud::Cloud {
    pub async fn my_cosmetics(&self, token: &str) -> Result<MyCosmetics> {
        self.send(self.client().get(self.url("/v1/me/cosmetics")), Some(token))
            .await
    }

    pub async fn service_items(&self) -> Result<Vec<ServiceItem>> {
        #[derive(Deserialize)]
        struct Items {
            items: Vec<ServiceItem>,
        }
        let i: Items = self
            .send(self.client().get(self.url("/v1/cosmetics")), None)
            .await?;
        Ok(i.items)
    }

    pub async fn equip(&self, token: &str, item: &str) -> Result<BTreeMap<Slot, String>> {
        let e: EquippedAnswer = self
            .send(
                self.client()
                    .post(self.url("/v1/me/cosmetics/equip"))
                    .json(&serde_json::json!({ "item": item })),
                Some(token),
            )
            .await?;
        Ok(e.equipped)
    }

    pub async fn unequip(&self, token: &str, slot: Slot) -> Result<BTreeMap<Slot, String>> {
        let e: EquippedAnswer = self
            .send(
                self.client()
                    .post(self.url("/v1/me/cosmetics/unequip"))
                    .json(&serde_json::json!({ "slot": slot })),
                Some(token),
            )
            .await?;
        Ok(e.equipped)
    }

    /// Whether other players' games may show you as a Swoop user.
    pub async fn show_badge(&self, token: &str) -> Result<bool> {
        let s: BadgeAnswer = self
            .send(self.client().get(self.url("/v1/me/settings")), Some(token))
            .await?;
        Ok(s.show_badge)
    }

    pub async fn set_show_badge(&self, token: &str, show: bool) -> Result<bool> {
        let s: BadgeAnswer = self
            .send(
                self.client()
                    .post(self.url("/v1/me/settings"))
                    .json(&serde_json::json!({ "showBadge": show })),
                Some(token),
            )
            .await?;
        Ok(s.show_badge)
    }

    /// A cosmetic texture, only from this API, checked against the hash in its address.
    async fn cosmetic_texture(&self, url: &str) -> Result<Vec<u8>> {
        let hash = asset_hash(url).context("unexpected texture address")?;
        if !url.starts_with(&self.url("/v1/cosmetics/assets/")) {
            bail!("unexpected texture address");
        }
        let res = self.client().get(url).send().await?.error_for_status()?;
        let bytes = res.bytes().await?;
        if bytes.len() > MAX_TEXTURE || sha256_hex(&bytes) != hash {
            bail!("that texture didn't match its address");
        }
        Ok(bytes.to_vec())
    }
}

/// Brings `uuid`'s cosmetics from the service into the local copy, and downloads the textures
/// of what's equipped that this build doesn't carry. Returns the new copy.
pub async fn sync(
    cloud: &crate::cloud::Cloud,
    dirs: &Dirs,
    token: &str,
    uuid: &str,
) -> Result<Remote> {
    let mine = cloud.my_cosmetics(token).await?;
    let mut remote = Remote::load(dirs, uuid).unwrap_or_default();
    remote.mine = mine;
    remote.synced = crate::cloud::unix_now();
    fetch_textures(cloud, dirs, &mut remote).await;
    remote.save(dirs, uuid)?;
    Ok(remote)
}

/// Saves a new equipped set (from equip or unequip) into the local copy, fetching textures.
pub async fn set_equipped(
    cloud: &crate::cloud::Cloud,
    dirs: &Dirs,
    uuid: &str,
    equipped: BTreeMap<Slot, String>,
) -> Result<Remote> {
    let mut remote = Remote::load(dirs, uuid).unwrap_or_default();
    remote.mine.equipped = equipped;
    fetch_textures(cloud, dirs, &mut remote).await;
    remote.save(dirs, uuid)?;
    Ok(remote)
}

/// Textures for equipped items the bundle doesn't carry. A failure leaves the item without a
/// texture this time; the next sync tries again.
async fn fetch_textures(cloud: &crate::cloud::Cloud, dirs: &Dirs, remote: &mut Remote) {
    let catalog = bundled();
    let missing: Vec<String> = remote
        .mine
        .equipped
        .values()
        .filter(|id| texture(&catalog, &Bundled, id).is_none())
        .filter(|id| remote.cached_texture(dirs, id).is_none())
        .cloned()
        .collect();
    if missing.is_empty() {
        return;
    }
    let Ok(items) = cloud.service_items().await else {
        return;
    };
    for item in items {
        if let Some(url) = item.texture {
            remote.textures.insert(item.id, url);
        }
    }
    for id in missing {
        let Some(url) = remote.textures.get(&id).cloned() else {
            continue;
        };
        let Some(hash) = asset_hash(&url).map(str::to_string) else {
            continue;
        };
        if let Ok(png) = cloud.cosmetic_texture(&url).await {
            let _ = crate::net::write_atomic(&asset_dir(dirs).join(format!("{hash}.png")), &png);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const FIXTURE: &str = include_str!("cosmetics/testdata/catalog.json");

    fn fixture() -> Catalog {
        Catalog::parse(FIXTURE).unwrap()
    }

    fn fixture_textures() -> Folder {
        Folder(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/cosmetics/testdata"))
    }

    fn temp(tag: &str) -> PathBuf {
        let root =
            std::env::temp_dir().join(format!("swoop-cosmetics-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        root
    }

    const UUID: &str = "069a79f4-44e9-4726-a5be-fca90e38aaf5";
    const KEY: &str = "069a79f444e94726a5befca90e38aaf5";

    fn account() -> Account {
        Account {
            name: "Notch".into(),
            uuid: KEY.into(),
            access_token: "0".into(),
            user_type: "msa".into(),
        }
    }

    #[test]
    fn parses_the_contract_shape() {
        let c = fixture();
        assert_eq!(c.version, 1);
        assert!(c.sample);
        assert_eq!(c.categories.len(), 4);
        assert_eq!(c.partners[0].id, "test-partner");
        assert_eq!(c.coin_packs[1].bonus, 100);
        assert!((c.coin_packs[1].price_usd - 9.99).abs() < 1e-9);
        let cape = c.item("cape-test").unwrap();
        assert_eq!(cape.coins, 499);
        assert_eq!(cape.tags, ["animated"]);
        assert_eq!(cape.slot(), Some(Slot::Cape));
        assert_eq!(c.item("hat-test").unwrap().texture, None);
        assert_eq!(c.item("bundle-test").unwrap().slot(), None);
        assert_eq!(
            c.item("cape-partner").unwrap().partner.as_deref(),
            Some("test-partner")
        );
    }

    #[test]
    fn unknown_fields_pass_through_and_round_trip() {
        let json = r#"{"version":1,"items":[{"id":"cape-a","name":"A","category":"capes",
            "priceUsd":1.0,"coins":100,"icon":"icons/a.png","description":"Soft."}]}"#;
        let c = Catalog::parse(json).unwrap();
        assert_eq!(c.items[0].extra["description"], "Soft.");
        let again = Catalog::parse(&serde_json::to_string(&c).unwrap()).unwrap();
        assert_eq!(again, c);
        // Serialised in the contract's camelCase.
        let v = serde_json::to_value(&c).unwrap();
        assert!(v["items"][0]["priceUsd"].is_number());
        assert!(v["coinPacks"].is_array());
    }

    #[test]
    fn bundled_catalog_always_loads() {
        // Empty without assets/cosmetics/catalog.json; otherwise the real one, which must parse.
        let c = bundled();
        assert_eq!(c.version, 1);
        if !bundle::CATALOG.trim().is_empty() {
            let c =
                Catalog::parse(bundle::CATALOG).expect("assets/cosmetics/catalog.json is valid");
            for item in &c.items {
                assert!(valid_id(&item.id), "{} isn't a kebab-case id", item.id);
            }
        }
        for (path, bytes) in bundle::TEXTURES {
            assert!(path.starts_with("textures/"), "{path}");
            assert!(bytes.starts_with(b"\x89PNG"), "{path} isn't a PNG");
            assert!(Bundled.read(path).is_some());
        }
    }

    #[test]
    fn slots_follow_categories() {
        assert_eq!(Slot::for_category("capes"), Some(Slot::Cape));
        assert_eq!(Slot::for_category("wings"), Some(Slot::Wings));
        assert_eq!(Slot::for_category("pets"), Some(Slot::Pet));
        assert_eq!(Slot::for_category("bodywear"), Some(Slot::Body));
        assert_eq!(Slot::for_category("hats"), Some(Slot::Hat));
        assert_eq!(Slot::for_category("emotes"), Some(Slot::Emote));
        assert_eq!(Slot::for_category("bundles"), None);
        assert_eq!(serde_json::to_string(&Slot::Body).unwrap(), "\"body\"");
    }

    #[test]
    fn player_keys() {
        assert_eq!(player_key(UUID).unwrap(), KEY);
        assert_eq!(player_key(&KEY.to_uppercase()).unwrap(), KEY);
        assert!(player_key("Notch").is_err());
        assert!(player_key("").is_err());
    }

    #[test]
    fn sample_locker_owns_a_few_things() {
        let c = fixture();
        let l = Locker::sample(&c);
        assert!(l.sample);
        assert_eq!(l.coins, SAMPLE_COINS);
        // The first non-partner cape, wings and hat; no partner items.
        assert_eq!(l.owned, ["cape-test", "wings-test", "hat-test"]);
        assert!(Locker::sample(&Catalog::default()).owned.is_empty());
    }

    #[test]
    fn locker_loads_saves_and_reseeds() {
        let root = temp("locker");
        let dirs = Dirs { root: root.clone() };
        let c = fixture();
        // Nothing saved: a sample one, not written until something changes.
        let mut l = Locker::load(&dirs, &c);
        assert_eq!(l, Locker::sample(&c));
        assert!(!locker_path(&dirs).exists());
        l.equip(&c, UUID, "cape-test").unwrap();
        l.save(&dirs).unwrap();
        assert_eq!(Locker::load(&dirs, &c), l);
        // The catalog was replaced: a sample locker gets new sample items, keeps its Coins.
        let other = Catalog::parse(
            r#"{"items":[{"id":"cape-new","name":"New","category":"capes","priceUsd":1,"coins":1}]}"#,
        )
        .unwrap();
        let reseeded = Locker::load(&dirs, &other);
        assert_eq!(reseeded.owned, ["cape-new"]);
        assert_eq!(reseeded.coins, SAMPLE_COINS);
        // On sale: a locker file on this computer gives nothing away.
        let on_sale = Catalog { sample: false, ..c };
        assert_eq!(Locker::load(&dirs, &on_sale), Locker::default());
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn bundles_own_their_items() {
        let c = fixture();
        let l = Locker {
            owned: vec!["bundle-test".into()],
            ..Locker::default()
        };
        assert!(l.owns(&c, "cape-partner"));
        assert!(l.owns(&c, "hat-test"));
        assert!(!l.owns(&c, "cape-test"));
        let ids: Vec<_> = l.owned_items(&c).iter().map(|i| i.id.as_str()).collect();
        assert_eq!(ids, ["cape-partner", "hat-test", "bundle-test"]);
    }

    #[test]
    fn equip_and_unequip_per_account() {
        let c = fixture();
        let mut l = Locker::sample(&c);
        assert_eq!(l.equip(&c, UUID, "cape-test").unwrap(), Slot::Cape);
        assert_eq!(l.equip(&c, UUID, "wings-test").unwrap(), Slot::Wings);
        // Another account wears nothing.
        let other = "00000000000000000000000000000001";
        assert!(l.equipped_for(&c, other).is_empty());
        l.equip(&c, other, "hat-test").unwrap();
        assert_eq!(l.equipped_for(&c, KEY).len(), 2);
        assert_eq!(l.equipped_for(&c, other)[&Slot::Hat], "hat-test");

        // Not owned, not wearable, not real.
        assert!(l.equip(&c, UUID, "cape-partner").is_err());
        assert!(l.equip(&c, UUID, "bundle-test").is_err());
        assert!(l.equip(&c, UUID, "nope").is_err());
        assert!(l.equip(&c, "not-a-uuid", "cape-test").is_err());

        l.unequip(UUID, Slot::Cape).unwrap();
        assert_eq!(
            l.equipped_for(&c, UUID).into_iter().collect::<Vec<_>>(),
            [(Slot::Wings, "wings-test".to_string())]
        );
        l.unequip(UUID, Slot::Wings).unwrap();
        assert!(!l.equipped.contains_key(KEY));
    }

    #[test]
    fn equipped_drops_what_is_gone() {
        let c = fixture();
        let mut l = Locker::sample(&c);
        let mut slots = BTreeMap::new();
        slots.insert(Slot::Cape, "cape-gone".to_string());
        slots.insert(Slot::Wings, "cape-test".to_string()); // wrong slot
        slots.insert(Slot::Hat, "hat-test".to_string());
        l.equipped.insert(KEY.into(), slots);
        let worn = l.equipped_for(&c, UUID);
        assert_eq!(worn.len(), 1);
        assert_eq!(worn[&Slot::Hat], "hat-test");
    }

    #[test]
    fn writes_the_game_file_per_the_contract() {
        let game = temp("game");
        let c = fixture();
        let mut l = Locker {
            owned: vec![
                "cape-test".into(),
                "wings-test".into(),
                "bundle-test".into(),
            ],
            ..Locker::sample(&c)
        };
        l.equip(&c, UUID, "cape-test").unwrap();
        l.equip(&c, UUID, "wings-test").unwrap();
        l.equip(&c, UUID, "hat-test").unwrap();

        let f = write_game_file(&game, &account(), &c, &l, &fixture_textures()).unwrap();
        let written: serde_json::Value =
            serde_json::from_slice(&std::fs::read(game.join("swoop/cosmetics.json")).unwrap())
                .unwrap();
        assert_eq!(
            written,
            serde_json::json!({
                "version": 1,
                "player": KEY,
                "equipped": { "cape": "cape-test", "wings": "wings-test", "hat": "hat-test" },
                "textures": {
                    "cape-test": "cosmetics/cape-test.png",
                    "wings-test": "cosmetics/wings-test.png"
                }
            })
        );
        assert_eq!(f.textures.len(), 2);
        let fixture_png =
            std::fs::read(fixture_textures().0.join("textures/capes/cape-test.png")).unwrap();
        assert_eq!(
            std::fs::read(game.join("swoop/cosmetics/cape-test.png")).unwrap(),
            fixture_png
        );
        assert!(game.join("swoop/cosmetics/wings-test.png").exists());

        // Next launch with the cape swapped for one with no texture in this build: the old
        // cape's file goes, the new one is still listed as worn, other files stay.
        std::fs::write(game.join("swoop/cosmetics/notes.txt"), "mine").unwrap();
        l.owned.push("cape-partner".into());
        l.equip(&c, UUID, "cape-partner").unwrap();
        l.unequip(UUID, Slot::Wings).unwrap();
        let f = write_game_file(&game, &account(), &c, &l, &fixture_textures()).unwrap();
        assert_eq!(f.equipped[&Slot::Cape], "cape-partner");
        assert!(f.textures.is_empty());
        assert!(!game.join("swoop/cosmetics/cape-test.png").exists());
        assert!(!game.join("swoop/cosmetics/wings-test.png").exists());
        assert!(game.join("swoop/cosmetics/notes.txt").exists());
        let _ = std::fs::remove_dir_all(game);
    }

    #[test]
    fn writes_an_empty_file_when_nothing_is_worn() {
        let game = temp("empty");
        let f = write_game_file(
            &game,
            &Account::offline("Steve"),
            &fixture(),
            &Locker::default(),
            &fixture_textures(),
        )
        .unwrap();
        assert!(f.equipped.is_empty());
        let v: serde_json::Value =
            serde_json::from_slice(&std::fs::read(game.join("swoop/cosmetics.json")).unwrap())
                .unwrap();
        assert_eq!(v["equipped"], serde_json::json!({}));
        assert_eq!(v["player"].as_str().unwrap().len(), 32);
        let _ = std::fs::remove_dir_all(game);
    }

    #[test]
    fn launch_file_uses_the_saved_locker() {
        let root = temp("launch");
        let dirs = Dirs {
            root: root.join("data"),
        };
        let game = root.join("game");
        let f = write_for_launch(&dirs, &game, &account()).unwrap();
        assert_eq!(f.player, KEY);
        assert!(game.join("swoop/cosmetics.json").exists());
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn test_folder_textures_survive_the_launch() {
        let root = temp("testfolder");
        let game = root.join("game");
        let folder = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../mods/swoop-common/src/test/resources/cosmetics");
        // Twice: the second launch is the one that used to clear the walks' textures.
        for _ in 0..2 {
            let f = write_test_folder(&game, &account(), &folder).unwrap();
            assert_eq!(f.player, KEY);
            assert_eq!(f.equipped.get(&Slot::Cape).unwrap(), "cape-test");
            assert_eq!(f.equipped.get(&Slot::Wings).unwrap(), "wings-test");
            assert_eq!(f.textures["cape-test"], "cosmetics/cape-test.png");
            for id in ["cape-test", "wings-test"] {
                assert_eq!(
                    std::fs::read(game.join(format!("swoop/cosmetics/{id}.png"))).unwrap(),
                    std::fs::read(folder.join(format!("{id}.png"))).unwrap()
                );
            }
        }
        assert!(write_test_folder(&game, &account(), &root.join("missing")).is_err());
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn folder_textures_stay_inside() {
        let t = fixture_textures();
        assert!(t.read("textures/capes/cape-test.png").is_some());
        assert!(t.read("../testdata/catalog.json").is_none());
        assert!(t.read("/etc/hosts").is_none());
        assert!(t.read("textures/capes/missing.png").is_none());
        assert!(texture(&fixture(), &t, "hat-test").is_none());
        assert!(texture(&fixture(), &t, "wings-test").is_some());
    }

    fn msa() -> Account {
        account()
    }

    fn sign_in_locally(dirs: &Dirs) {
        let store = crate::cloud::SessionStore {
            sessions: vec![crate::cloud::CloudSession {
                uuid: KEY.into(),
                name: "Notch".into(),
                token: String::new(),
                expires_at: u64::MAX,
            }],
        };
        store
            .save_to(&crate::cloud::SessionStore::path(dirs))
            .unwrap();
    }

    #[tokio::test]
    async fn syncs_from_the_service_and_wears_it_at_launch() {
        use crate::cloud::tests::{Seen, mock};
        use std::sync::{Arc, Mutex};
        let root = temp("remote");
        let dirs = Dirs {
            root: root.join("data"),
        };
        let png = "not really a png";
        let hash = sha256_hex(png.as_bytes());
        // The mock's own address, for the texture links it hands out.
        let base = Arc::new(Mutex::new(String::new()));
        let (api, seen) = mock(Arc::new({
            let base = base.clone();
            move |r: &Seen| {
                let body = match r.path.as_str() {
                    "/v1/me/cosmetics" => {
                        r#"{"owned":[{"id":"cape-new","source":"paynow","granted":5},
                        {"id":"wings-test","source":"admin","granted":6}],
                        "equipped":{"cape":"cape-new","hat":"Bad Id"}}"#
                            .to_string()
                    }
                    "/v1/cosmetics" => format!(
                        r#"{{"items":[{{"id":"cape-new","kind":"cape","name":"New",
                        "texture":"{}/v1/cosmetics/assets/{hash}.png"}}]}}"#,
                        base.lock().unwrap()
                    ),
                    p if p.ends_with(".png") => png.to_string(),
                    _ => return (404, vec![], "{}".into()),
                };
                (200, vec![], body)
            }
        }))
        .await;
        *base.lock().unwrap() = api.clone();
        let cloud = crate::cloud::Cloud::with_urls(&crate::Net::new().unwrap(), &api, &api);

        let remote = sync(&cloud, &dirs, "tok", KEY).await.unwrap();
        assert_eq!(remote.owned_ids(), ["cape-new", "wings-test"]);
        assert_eq!(
            remote.cached_texture(&dirs, "cape-new").unwrap(),
            png.as_bytes()
        );
        assert!(
            seen.lock()
                .unwrap()
                .iter()
                .any(|s| s.path == "/v1/me/cosmetics" && s.auth.as_deref() == Some("Bearer tok"))
        );
        let again = set_equipped(&cloud, &dirs, KEY, BTreeMap::new())
            .await
            .unwrap();
        assert!(again.mine.equipped.is_empty());
        assert_eq!(again.owned_ids().len(), 2);
        let remote = set_equipped(&cloud, &dirs, KEY, remote.mine.equipped.clone())
            .await
            .unwrap();
        assert_eq!(remote.mine.equipped.len(), 2);

        // Not signed in: the local locker. Signed in: what the service said, bad ids dropped.
        let game = root.join("game");
        let f = write_for_launch(&dirs, &game, &msa()).unwrap();
        assert!(f.equipped.is_empty());
        sign_in_locally(&dirs);
        let f = write_for_launch(&dirs, &game, &msa()).unwrap();
        assert_eq!(f.equipped.len(), 1);
        assert_eq!(f.equipped[&Slot::Cape], "cape-new");
        assert_eq!(
            std::fs::read(game.join("swoop/cosmetics/cape-new.png")).unwrap(),
            png.as_bytes()
        );
        // An offline account with the same UUID never uses it.
        let offline = Account {
            user_type: "legacy".into(),
            ..account()
        };
        let f = write_for_launch(&dirs, &game, &offline).unwrap();
        assert!(f.equipped.is_empty());
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn texture_addresses_name_their_hash() {
        let h = "a".repeat(64);
        assert_eq!(
            asset_hash(&format!("https://x/v1/cosmetics/assets/{h}.png")),
            Some(h.as_str())
        );
        assert_eq!(
            asset_hash(&format!("https://x/{}.png", "A".repeat(64))),
            None
        );
        assert_eq!(asset_hash("https://x/abc.png"), None);
        assert_eq!(asset_hash(&format!("https://x/{h}.jpg")), None);
    }
}
