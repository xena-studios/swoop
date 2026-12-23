//! Tebex checkout, built but not sent. Tebex's Headless API sells through three steps:
//! create a basket, add the item's package to it, then send the player to the basket's
//! checkout link. This module only builds those requests and reads the answers; it has no
//! network code, so nothing reaches Tebex from here, and nothing is built at all without a
//! public token.
//!
//! The token and the catalog-id → package-id map come from `$SWOOP_HOME/cosmetics/tebex.json`
//! (`{"publicToken": "...", "packages": {"cape-alabaster": 123}}`); `SWOOP_TEBEX_TOKEN` overrides
//! the token. A public token is safe to ship: it can only open baskets.

use super::Catalog;
use crate::Dirs;
use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::BTreeMap;

/// Tebex's Headless API.
pub const API: &str = "https://headless.tebex.io/api";

/// The error when there's no token: the owner hasn't set up the Tebex account yet.
pub const NOT_SET_UP: &str = "The store isn't set up yet.";

/// Where Tebex sends the player after paying or backing out.
pub const COMPLETE_URL: &str = "https://swoopclient.com/store/thanks";
pub const CANCEL_URL: &str = "https://swoopclient.com/store";

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Config {
    /// The webstore's public (Headless) token.
    pub public_token: Option<String>,
    /// Catalog item or coin pack id → Tebex package id.
    pub packages: BTreeMap<String, u64>,
}

impl Config {
    pub fn path(dirs: &Dirs) -> std::path::PathBuf {
        dirs.root.join("cosmetics").join("tebex.json")
    }

    /// The saved config, with `SWOOP_TEBEX_TOKEN` over its token.
    pub fn load(dirs: &Dirs) -> Self {
        let mut cfg: Config = std::fs::read(Self::path(dirs))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default();
        if let Ok(token) = std::env::var("SWOOP_TEBEX_TOKEN") {
            cfg.public_token = Some(token);
        }
        cfg
    }

    /// The token, or the "not set up" error.
    pub fn token(&self) -> Result<&str> {
        match self.public_token.as_deref().map(str::trim) {
            Some(t) if !t.is_empty() => Ok(t),
            _ => bail!(NOT_SET_UP),
        }
    }
}

/// An HTTP request, described rather than sent.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Request {
    pub method: &'static str,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub body: Value,
}

fn post(url: String, body: Value) -> Request {
    Request {
        method: "POST",
        url,
        headers: vec![
            ("Content-Type".into(), "application/json".into()),
            ("Accept".into(), "application/json".into()),
        ],
        body,
    }
}

/// Path segments come from config and Tebex's answers; keep them to what Tebex hands out.
fn segment(s: &str, what: &str) -> Result<String> {
    if s.is_empty()
        || !s
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        bail!("Tebex {what} has characters it shouldn't");
    }
    Ok(s.to_string())
}

/// Who's buying: Tebex grants Minecraft packages by name and UUID.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Buyer {
    pub username: String,
    /// Without dashes.
    pub uuid: String,
}

/// Step 1: a new basket for the buyer.
pub fn create_basket(cfg: &Config, buyer: &Buyer, item: &str) -> Result<Request> {
    let token = segment(cfg.token()?, "token")?;
    Ok(post(
        format!("{API}/accounts/{token}/baskets"),
        json!({
            "complete_url": COMPLETE_URL,
            "cancel_url": CANCEL_URL,
            "complete_auto_redirect": true,
            "username": buyer.username,
            "custom": { "uuid": buyer.uuid, "item": item },
        }),
    ))
}

/// Step 2: the item's package into the basket `create_basket` made.
pub fn add_package(cfg: &Config, basket: &str, package_id: u64) -> Result<Request> {
    cfg.token()?;
    let basket = segment(basket, "basket id")?;
    Ok(post(
        format!("{API}/baskets/{basket}/packages"),
        json!({ "package_id": package_id, "quantity": 1 }),
    ))
}

/// The basket id from step 1's answer (`data.ident`).
pub fn basket_ident(answer: &Value) -> Result<String> {
    answer["data"]["ident"]
        .as_str()
        .map(String::from)
        .context("Tebex's answer has no basket")
}

/// Step 3: where to send the player, from the basket (`data.links.checkout`).
pub fn checkout_url(answer: &Value) -> Result<String> {
    let url = answer["data"]["links"]["checkout"]
        .as_str()
        .context("Tebex's answer has no checkout link")?;
    if !url.starts_with("https://") {
        bail!("Tebex's checkout link isn't https");
    }
    Ok(url.to_string())
}

/// The first two requests of a checkout for one catalog item or coin pack, checked against
/// the catalog and config. The second needs the basket id from the first's answer, so it's
/// returned as the package id to pass to `add_package`.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Checkout {
    pub basket: Request,
    pub package_id: u64,
}

pub fn checkout(cfg: &Config, catalog: &Catalog, id: &str, buyer: &Buyer) -> Result<Checkout> {
    cfg.token()?;
    let name = catalog
        .item(id)
        .map(|i| i.name.clone())
        .or_else(|| {
            catalog
                .coin_packs
                .iter()
                .find(|p| p.id == id)
                .map(|p| format!("{} Coins", p.coins + p.bonus))
        })
        .with_context(|| format!("There's nothing called {id} in the store"))?;
    let package_id = *cfg
        .packages
        .get(id)
        .with_context(|| format!("{name} isn't for sale yet"))?;
    Ok(Checkout {
        basket: create_basket(cfg, buyer, id)?,
        package_id,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn catalog() -> Catalog {
        Catalog::parse(include_str!("testdata/catalog.json")).unwrap()
    }

    fn buyer() -> Buyer {
        Buyer {
            username: "Notch".into(),
            uuid: "069a79f444e94726a5befca90e38aaf5".into(),
        }
    }

    fn configured() -> Config {
        Config {
            public_token: Some("abc123-def".into()),
            packages: BTreeMap::from([("cape-test".into(), 42), ("coins-1000".into(), 7)]),
        }
    }

    #[test]
    fn no_token_means_not_set_up() {
        for cfg in [
            Config::default(),
            Config {
                public_token: Some("  ".into()),
                ..configured()
            },
        ] {
            let e = checkout(&cfg, &catalog(), "cape-test", &buyer()).unwrap_err();
            assert_eq!(e.to_string(), NOT_SET_UP);
            assert_eq!(
                create_basket(&cfg, &buyer(), "cape-test")
                    .unwrap_err()
                    .to_string(),
                NOT_SET_UP
            );
            assert!(add_package(&cfg, "basket", 1).is_err());
        }
    }

    #[test]
    fn builds_the_basket_request() {
        let c = checkout(&configured(), &catalog(), "cape-test", &buyer()).unwrap();
        assert_eq!(c.package_id, 42);
        assert_eq!(c.basket.method, "POST");
        assert_eq!(
            c.basket.url,
            "https://headless.tebex.io/api/accounts/abc123-def/baskets"
        );
        assert_eq!(c.basket.body["username"], "Notch");
        assert_eq!(c.basket.body["custom"]["item"], "cape-test");
        assert_eq!(
            c.basket.body["custom"]["uuid"],
            "069a79f444e94726a5befca90e38aaf5"
        );
        assert_eq!(c.basket.body["complete_url"], COMPLETE_URL);
        assert!(
            c.basket
                .headers
                .contains(&("Content-Type".into(), "application/json".into()))
        );
    }

    #[test]
    fn coin_packs_check_out_too() {
        let c = checkout(&configured(), &catalog(), "coins-1000", &buyer()).unwrap();
        assert_eq!(c.package_id, 7);
    }

    #[test]
    fn unknown_or_unmapped_items_fail() {
        let e = checkout(&configured(), &catalog(), "nope", &buyer()).unwrap_err();
        assert!(e.to_string().contains("nothing called nope"));
        let e = checkout(&configured(), &catalog(), "wings-test", &buyer()).unwrap_err();
        assert_eq!(e.to_string(), "Test Wings isn't for sale yet");
    }

    #[test]
    fn adds_the_package_then_reads_the_checkout_link() {
        let answer = json!({ "data": { "ident": "bskt-9f", "links": {} } });
        let ident = basket_ident(&answer).unwrap();
        let req = add_package(&configured(), &ident, 42).unwrap();
        assert_eq!(
            req.url,
            "https://headless.tebex.io/api/baskets/bskt-9f/packages"
        );
        assert_eq!(req.body, json!({ "package_id": 42, "quantity": 1 }));

        let done = json!({ "data": { "links": { "checkout": "https://pay.tebex.io/bskt-9f" } } });
        assert_eq!(checkout_url(&done).unwrap(), "https://pay.tebex.io/bskt-9f");
        assert!(checkout_url(&json!({ "data": {} })).is_err());
        assert!(checkout_url(&json!({ "data": { "links": { "checkout": "http://x" } } })).is_err());
        assert!(basket_ident(&json!({})).is_err());
    }

    #[test]
    fn refuses_odd_path_segments() {
        let cfg = Config {
            public_token: Some("../evil".into()),
            ..configured()
        };
        assert!(create_basket(&cfg, &buyer(), "cape-test").is_err());
        assert!(add_package(&configured(), "a/b", 1).is_err());
    }

    #[test]
    fn config_loads_from_the_data_dir() {
        let root = std::env::temp_dir().join(format!("swoop-tebex-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let dirs = Dirs { root: root.clone() };
        // Nothing saved (and the test environment sets no token).
        if std::env::var_os("SWOOP_TEBEX_TOKEN").is_none() {
            assert_eq!(
                Config::load(&dirs).token().unwrap_err().to_string(),
                NOT_SET_UP
            );
        }
        crate::net::write_atomic(
            &Config::path(&dirs),
            br#"{"publicToken":"tok","packages":{"cape-test":5}}"#,
        )
        .unwrap();
        let cfg = Config::load(&dirs);
        assert_eq!(cfg.packages["cape-test"], 5);
        if std::env::var_os("SWOOP_TEBEX_TOKEN").is_none() {
            assert_eq!(cfg.token().unwrap(), "tok");
        }
        let _ = std::fs::remove_dir_all(root);
    }
}
