use crate::{Event, Reporter};
use anyhow::{Context, Result, bail};
use futures::{StreamExt, stream};
use serde::de::DeserializeOwned;
use sha1::{Digest, Sha1};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

const RETRIES: usize = 3;
/// The largest single download (a Java runtime is ~200 MB, a big modpack less than this).
const MAX_DOWNLOAD: u64 = 1024 * 1024 * 1024;

#[derive(Clone)]
pub struct Net {
    client: reqwest::Client,
    /// Downloads at once (prefs.rs `parallel_downloads`).
    parallel: usize,
}

/// One file to fetch. `sha1`/`size` are verified when known.
#[derive(Debug, Clone)]
pub struct Download {
    pub url: String,
    pub path: PathBuf,
    pub sha1: Option<String>,
    pub size: Option<u64>,
}

impl Net {
    pub fn new() -> Result<Self> {
        Self::with_prefs(&crate::prefs::Prefs::default())
    }

    /// A client that honours the player's proxy and download limit.
    pub fn with_prefs(prefs: &crate::prefs::Prefs) -> Result<Self> {
        let mut builder = reqwest::Client::builder()
            .user_agent(concat!("Swoop/", env!("CARGO_PKG_VERSION")))
            .redirect(crate::mrpack::redirect_policy())
            .connect_timeout(std::time::Duration::from_secs(15))
            .timeout(std::time::Duration::from_secs(300));
        if let Some(proxy) = prefs
            .proxy
            .as_deref()
            .map(str::trim)
            .filter(|p| !p.is_empty())
        {
            builder = builder.proxy(reqwest::Proxy::all(proxy).context("the proxy address")?);
        }
        Ok(Self {
            client: builder.build()?,
            parallel: prefs.parallel(),
        })
    }

    /// The underlying HTTP client, for requests that aren't plain downloads.
    pub fn client(&self) -> &reqwest::Client {
        &self.client
    }

    pub async fn bytes(&self, url: &str) -> Result<Vec<u8>> {
        let mut last = None;
        for attempt in 0..RETRIES {
            if attempt > 0 {
                tokio::time::sleep(std::time::Duration::from_millis(500 * attempt as u64)).await;
            }
            match self.try_bytes(url).await {
                Ok(b) => return Ok(b),
                Err(e) => last = Some(e),
            }
        }
        Err(last.unwrap()).with_context(|| format!("GET {url}"))
    }

    async fn try_bytes(&self, url: &str) -> Result<Vec<u8>> {
        let mut res = self.client.get(url).send().await?.error_for_status()?;
        // Some URLs come from servers and packs: never read an endless body into memory.
        if res.content_length().is_some_and(|n| n > MAX_DOWNLOAD) {
            bail!("{url} is too big to download");
        }
        let mut out = Vec::new();
        while let Some(chunk) = res.chunk().await? {
            if out.len() as u64 + chunk.len() as u64 > MAX_DOWNLOAD {
                bail!("{url} is too big to download");
            }
            out.extend_from_slice(&chunk);
        }
        Ok(out)
    }

    pub async fn json<T: DeserializeOwned>(&self, url: &str) -> Result<T> {
        let bytes = self.bytes(url).await?;
        serde_json::from_slice(&bytes).with_context(|| format!("parsing {url}"))
    }

    /// Fetch JSON and keep a copy on disk. If the network is down, the cached
    /// copy is used instead, so installed versions still launch offline.
    /// With a known `sha1`, a matching cached file is used without any request.
    pub async fn json_cached<T: DeserializeOwned>(
        &self,
        url: &str,
        cache: &Path,
        sha1: Option<&str>,
    ) -> Result<T> {
        if let (Some(want), Ok(bytes)) = (sha1, std::fs::read(cache))
            && sha1_hex(&bytes).eq_ignore_ascii_case(want)
        {
            return Ok(serde_json::from_slice(&bytes)?);
        }
        let bytes = match self.bytes(url).await {
            Ok(b) => {
                // A known hash is checked before the file is kept or read.
                if let Some(want) = sha1 {
                    let got = sha1_hex(&b);
                    if !got.eq_ignore_ascii_case(want) {
                        bail!("{url} didn't match its checksum (expected {want}, got {got})");
                    }
                }
                write_atomic(cache, &b)?;
                b
            }
            // Offline: the cached copy, unless a known hash already ruled it out above.
            Err(e) if sha1.is_none() => std::fs::read(cache).map_err(|_| e)?,
            Err(e) => return Err(e),
        };
        serde_json::from_slice(&bytes).with_context(|| format!("parsing {url}"))
    }

    /// Download everything that isn't already on disk, in parallel.
    pub async fn download_all(&self, items: Vec<Download>, report: &Reporter) -> Result<()> {
        // Different names can share a file (e.g. identical assets), so dedupe by path.
        let mut seen = std::collections::HashSet::new();
        let todo: Vec<Download> = items
            .into_iter()
            .filter(|d| seen.insert(d.path.clone()) && !is_present(d))
            .collect();
        let total = todo.len();
        if total == 0 {
            return Ok(());
        }
        let done = Arc::new(AtomicUsize::new(0));
        report(Event::Progress { done: 0, total });

        let results: Vec<Result<()>> = stream::iter(todo)
            .map(|d| {
                let done = done.clone();
                let report = report.clone();
                async move {
                    self.download_one(&d).await?;
                    let n = done.fetch_add(1, Ordering::Relaxed) + 1;
                    report(Event::Progress { done: n, total });
                    Ok(())
                }
            })
            .buffer_unordered(self.parallel)
            .collect()
            .await;

        let errors: Vec<_> = results.into_iter().filter_map(Result::err).collect();
        if let Some(first) = errors.into_iter().next() {
            return Err(first);
        }
        Ok(())
    }

    async fn download_one(&self, d: &Download) -> Result<()> {
        let bytes = self.bytes(&d.url).await?;
        if let Some(want) = &d.sha1 {
            let got = sha1_hex(&bytes);
            if &got != want {
                bail!("hash mismatch for {} (expected {want}, got {got})", d.url);
            }
        }
        let path = d.path.clone();
        tokio::task::spawn_blocking(move || write_atomic(&path, &bytes)).await??;
        Ok(())
    }
}

/// Cheap check: a file with the right size counts as present. Files with no
/// known size but a known hash get hashed.
fn is_present(d: &Download) -> bool {
    let Ok(meta) = std::fs::metadata(&d.path) else {
        return false;
    };
    match (d.size, &d.sha1) {
        (Some(size), _) => meta.len() == size,
        (None, Some(sha1)) => std::fs::read(&d.path).is_ok_and(|b| &sha1_hex(&b) == sha1),
        (None, None) => true,
    }
}

pub fn sha1_hex(bytes: &[u8]) -> String {
    hex::encode(Sha1::digest(bytes))
}

/// Write via a temp file + rename, so a crash never leaves a half-written file. The temp
/// name is unique, so two writers of the same file (two installs, the app and the CLI)
/// never write into each other's temp file.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = unique_sibling(path, "part");
    if let Err(e) = std::fs::write(&tmp, bytes).and_then(|()| std::fs::rename(&tmp, path)) {
        let _ = std::fs::remove_file(&tmp);
        return Err(e).with_context(|| format!("writing {}", path.display()));
    }
    Ok(())
}

/// `<dir>/.<name>.<pid>-<n>.<ext>`: a name next to `path` that no other writer picks.
pub fn unique_sibling(path: &Path, ext: &str) -> PathBuf {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    path.with_file_name(format!(".{name}.{}-{n}.{ext}", std::process::id()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn write_atomic_uses_unique_temp_names() {
        let a = unique_sibling(Path::new("/x/lib.jar"), "part");
        let b = unique_sibling(Path::new("/x/lib.jar"), "part");
        assert_ne!(a, b);
        assert_eq!(a.parent(), Some(Path::new("/x")));

        let dir = std::env::temp_dir().join(format!("swoop-atomic-{}", std::process::id()));
        let file = dir.join("f.json");
        write_atomic(&file, b"one").unwrap();
        write_atomic(&file, b"two").unwrap();
        assert_eq!(std::fs::read(&file).unwrap(), b"two");
        // Nothing is left behind but the file itself.
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
