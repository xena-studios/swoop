//! LiteLoader: one jar LaunchWrapper starts on top of vanilla, for `.litemod` mods on 1.8 to
//! 1.12.2. Its last builds are from 2017, and the server that listed them for launchers
//! doesn't answer any more, so Swoop knows the final build of each version and its hash. The
//! files come from the author's own repository, which keeps every build.

use crate::loader::LoaderBuild;
use crate::version::VersionJson;
use anyhow::{Context, Result};
use serde_json::json;

const REPO: &str = "https://repo.mumfrey.com/content/repositories/snapshots/com/mumfrey/liteloader";

/// Game version, build, SHA-1 and size, newest first.
const BUILDS: &[(&str, &str, &str, u64)] = &[
    (
        "1.12.2",
        "20171128.144431-4",
        "d71bcab251d1b36e4827c8f7e7499596a1bd7c62",
        1680383,
    ),
    (
        "1.12.1",
        "20170904.174937-3",
        "e4a4ca371083391192d5a2dc6b97d0a2996e083c",
        1687807,
    ),
    (
        "1.12",
        "20170904.174625-9",
        "58453a5f375b0e3efe19125e73014145673eca80",
        1687699,
    ),
    (
        "1.11.2",
        "20170904.174310-11",
        "c76c4c716c8f727267f68f2dc4361fb580aaf9e6",
        1685422,
    ),
    (
        "1.11",
        "20170814.110841-8",
        "8e89317041dd55feba1dadbd3e84f3940113fc68",
        1577336,
    ),
    (
        "1.10.2",
        "20170201.221303-9",
        "4630866dd027974f526e7f2ca370296d3dc93db7",
        1559260,
    ),
    (
        "1.10",
        "20160728.094226-5",
        "8d91cbf433f08dc20bd54ac61bfeb523eb5522ba",
        1397049,
    ),
    (
        "1.9.4",
        "20160613.172849-17",
        "84c66682a7e615efe5d4b6162d0345ae81a2589f",
        1392083,
    ),
    (
        "1.9",
        "20160522.202455-18",
        "750390ec4e4bdd29be825918f5c8771f69f40755",
        1380321,
    ),
    (
        "1.8.9",
        "20160414.153538-10",
        "ba18ae3974825642845ef4891e72fe96644f5db0",
        1280555,
    ),
    (
        "1.8",
        "20160615.140722-1",
        "e8c86e871096bcccd81d98902d3bac72845c22b7",
        610627,
    ),
];

pub fn games() -> Vec<String> {
    BUILDS.iter().map(|b| b.0.to_string()).collect()
}

pub fn builds(game: &str) -> Vec<LoaderBuild> {
    BUILDS
        .iter()
        .filter(|b| b.0 == game)
        .map(|b| LoaderBuild {
            version: b.1.into(),
            label: b.0.into(),
            stable: true,
            recommended: true,
        })
        .collect()
}

pub fn profile(game: &str) -> Result<VersionJson> {
    let (_, build, sha1, size) = BUILDS
        .iter()
        .find(|b| b.0 == game)
        .with_context(|| format!("LiteLoader has no build for Minecraft {game}"))?;
    // The plain jar expects Mixin next to it; "-release" brings its own. 1.8 predates Mixin.
    let suffix = if game == "1.8" { "" } else { "-release" };
    let file = format!("liteloader-{game}-{build}{suffix}.jar");
    let profile = json!({
        "id": format!("{game}-LiteLoader{game}"),
        "mainClass": "net.minecraft.launchwrapper.Launch",
        "arguments": {
            "game": ["--tweakClass", "com.mumfrey.liteloader.launch.LiteLoaderTweaker"]
        },
        "libraries": [
            {
                "name": format!("com.mumfrey:liteloader:{game}-{build}"),
                "downloads": {"artifact": {
                    "path": format!("com/mumfrey/liteloader/{game}-SNAPSHOT/{file}"),
                    "url": format!("{REPO}/{game}-SNAPSHOT/{file}"),
                    "sha1": sha1,
                    "size": size,
                }}
            },
            {
                "name": "net.minecraft:launchwrapper:1.12",
                "url": "https://libraries.minecraft.net/",
                "sha1": "111e7bea9c968cdb3d06ef4632bf7ff0824d0f36",
                "size": 32999,
            },
            {
                "name": "org.ow2.asm:asm-all:5.2",
                "url": "https://repo1.maven.org/maven2/",
                "sha1": "2ea49e08b876bbd33e0a7ce75c8f371d29e1f10a",
                "size": 247787,
            },
        ],
    });
    serde_json::from_value(profile).context("LiteLoader's profile")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_build_has_a_profile() {
        for game in games() {
            assert_eq!(builds(&game).len(), 1);
            let p = profile(&game).unwrap();
            let art = p.libraries[0].downloads.as_ref().unwrap().artifact.clone();
            let art = art.unwrap();
            assert!(art.url.starts_with(REPO) && art.sha1.unwrap().len() == 40);
            assert_eq!(art.url.contains("-release"), game != "1.8");
        }
        assert!(builds("1.13").is_empty());
        assert!(profile("1.13").is_err());
    }
}
