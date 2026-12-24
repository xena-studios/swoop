use crate::{Event, Reporter};
use anyhow::{Context, Result, bail};
use futures::{StreamExt, stream};
use serde::de::DeserializeOwned;
use sha1::{Digest, Sha1};
use sha2::{Sha256, Sha512};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;
use tokio::io::{AsyncSeekExt, AsyncWriteExt};

const RETRIES: usize = 3;
/// Tries for a file download, over about eight seconds: a moment without a connection (Wi-Fi
/// reconnecting, a name that doesn't resolve) shouldn't end an install of a thousand files.
const FILE_TRIES: usize = 5;
/// A request that gets nothing at all for this long has stalled.
const STALL: Duration = Duration::from_secs(30);
/// The longest an API call may take in all. Downloads have no such limit: on a slow connection
/// a big file takes as long as it takes, and one that stops arriving is caught by [`STALL`].
const TOTAL: Duration = Duration::from_secs(300);
/// Stands in for "no limit" on downloads (reqwest can't lift a client's limit for one request).
const NO_LIMIT: Duration = Duration::from_secs(7 * 24 * 60 * 60);
/// A retried download that got this much further doesn't count as another failure.
const PROGRESS: u64 = 1024 * 1024;
/// The largest single download (a Java runtime is ~200 MB, a big modpack less than this).
const MAX_DOWNLOAD: u64 = 1024 * 1024 * 1024;

#[derive(Clone)]
pub struct Net {
    client: reqwest::Client,
    /// Downloads at once (prefs.rs `parallel_downloads`).
    pub(crate) parallel: usize,
}

/// One file to fetch. `sha1`/`size` are verified when known.
#[derive(Debug, Clone)]
pub struct Download {
    pub url: String,
    pub path: PathBuf,
    pub sha1: Option<String>,
    pub size: Option<u64>,
}

/// The checksum a download must have, in hex.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Sum {
    Sha1(String),
    Sha256(String),
    Sha512(String),
}

/// Hashes a file while it downloads: its SHA-1 always, and the checksum it's checked with.
struct Hasher {
    sha1: Sha1,
    sha256: Option<Sha256>,
    sha512: Option<Sha512>,
}

impl Hasher {
    fn new(want: Option<&Sum>) -> Self {
        Self {
            sha1: Sha1::new(),
            sha256: matches!(want, Some(Sum::Sha256(_))).then(Sha256::new),
            sha512: matches!(want, Some(Sum::Sha512(_))).then(Sha512::new),
        }
    }

    fn update(&mut self, bytes: &[u8]) {
        self.sha1.update(bytes);
        if let Some(h) = &mut self.sha256 {
            h.update(bytes);
        }
        if let Some(h) = &mut self.sha512 {
            h.update(bytes);
        }
    }

    /// The SHA-1, once the file is what was asked for.
    fn check(self, want: Option<&Sum>, url: &str) -> Result<String> {
        let sha1 = hex::encode(self.sha1.finalize());
        let (want, got) = match want {
            None => return Ok(sha1),
            Some(Sum::Sha1(w)) => (w, sha1.clone()),
            Some(Sum::Sha256(w)) => (w, hex::encode(self.sha256.unwrap_or_default().finalize())),
            Some(Sum::Sha512(w)) => (w, hex::encode(self.sha512.unwrap_or_default().finalize())),
        };
        if !got.eq_ignore_ascii_case(want.trim()) {
            bail!("hash mismatch for {url} (expected {want}, got {got})");
        }
        Ok(sha1)
    }
}

/// A temp file that's deleted unless it's moved into place first (also when a download is
/// cancelled).
pub(crate) struct Part(pub PathBuf);

impl Drop for Part {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// Whether the server answered, with an error of its own.
fn refused(e: &anyhow::Error) -> bool {
    e.downcast_ref::<reqwest::Error>()
        .is_some_and(|e| e.is_status())
}

/// A download as far as it got.
struct Partial<'a> {
    file: tokio::fs::File,
    hasher: Hasher,
    got: u64,
    want: Option<&'a Sum>,
}

impl Partial<'_> {
    async fn restart(&mut self) -> Result<()> {
        self.file.flush().await?;
        self.file.set_len(0).await?;
        self.file.rewind().await?;
        self.hasher = Hasher::new(self.want);
        self.got = 0;
        Ok(())
    }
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
            .connect_timeout(Duration::from_secs(15))
            .read_timeout(STALL)
            .timeout(TOTAL)
            // Requests to one server share a connection: notice when it's gone (the computer
            // slept, the network changed) instead of retrying on it.
            .http2_keep_alive_interval(Duration::from_secs(10))
            .http2_keep_alive_timeout(Duration::from_secs(10))
            .http2_adaptive_window(true);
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

    /// A small file, or a pack that's read from memory anyway. Use [`Net::fetch`] for anything
    /// that ends up on disk.
    pub async fn bytes(&self, url: &str) -> Result<Vec<u8>> {
        let mut last = None;
        for attempt in 0..RETRIES {
            if attempt > 0 {
                tokio::time::sleep(Duration::from_millis(500 * attempt as u64)).await;
            }
            match self.try_bytes(url).await {
                Ok(b) => return Ok(b),
                Err(e) => last = Some(e),
            }
        }
        Err(last.unwrap()).with_context(|| format!("GET {url}"))
    }

    async fn try_bytes(&self, url: &str) -> Result<Vec<u8>> {
        let req = self.client.get(url).timeout(NO_LIMIT);
        let mut res = req.send().await?.error_for_status()?;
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

    /// Download `url` to `path`, straight to disk: into a temp file next to it, hashed on the
    /// way, and moved into place once it's all there and matches `want`. Returns its SHA-1.
    /// When the connection breaks it carries on from where it was, if there's a checksum to
    /// catch a file that changed in between.
    pub async fn fetch(&self, url: &str, path: &Path, want: Option<&Sum>) -> Result<String> {
        if let Some(parent) = path.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }
        let part = Part(unique_sibling(path, "part"));
        let mut to = Partial {
            file: tokio::fs::File::create(&part.0)
                .await
                .with_context(|| format!("writing {}", path.display()))?,
            hasher: Hasher::new(want),
            got: 0,
            want,
        };
        let mut furthest = 0;
        let mut failures = 0;
        while let Err(e) = self.fetch_into(url, &mut to).await {
            // Getting further each time isn't failing, however often the connection breaks.
            if to.got >= furthest + PROGRESS {
                furthest = to.got;
                failures = 0;
            }
            failures += 1;
            // The server's "no" doesn't change by asking again.
            if failures >= FILE_TRIES || (failures >= RETRIES && refused(&e)) {
                return Err(e).with_context(|| format!("GET {url}"));
            }
            if want.is_none() {
                to.restart().await?;
            }
            tokio::time::sleep(Duration::from_millis(250 << failures)).await;
        }
        to.file.flush().await?;
        let sha1 = to.hasher.check(want, url)?;
        drop(to.file);
        tokio::fs::rename(&part.0, path)
            .await
            .with_context(|| format!("writing {}", path.display()))?;
        Ok(sha1)
    }

    /// One attempt of [`Net::fetch`]: add what's still missing.
    async fn fetch_into(&self, url: &str, to: &mut Partial<'_>) -> Result<()> {
        // As it is on the server: compressing jars again gains nothing, and ranges and sizes
        // are of the file itself.
        let mut req = self
            .client
            .get(url)
            .timeout(NO_LIMIT)
            .header(reqwest::header::ACCEPT_ENCODING, "identity");
        if to.got > 0 {
            req = req.header(reqwest::header::RANGE, format!("bytes={}-", to.got));
        }
        let res = req.send().await?;
        let starts_over = res.status() == reqwest::StatusCode::RANGE_NOT_SATISFIABLE
            || (res.status().is_success() && !resumes_at(&res, to.got));
        if to.got > 0 && starts_over {
            to.restart().await?;
        }
        let mut res = res.error_for_status()?;
        let too_big = || anyhow::anyhow!("{url} is too big to download");
        if res
            .content_length()
            .is_some_and(|n| to.got.saturating_add(n) > MAX_DOWNLOAD)
        {
            return Err(too_big());
        }
        while let Some(chunk) = res.chunk().await? {
            if to.got + chunk.len() as u64 > MAX_DOWNLOAD {
                return Err(too_big());
            }
            to.file.write_all(&chunk).await?;
            to.hasher.update(&chunk);
            to.got += chunk.len() as u64;
        }
        Ok(())
    }

    pub async fn json<T: DeserializeOwned>(&self, url: &str) -> Result<T> {
        let bytes = self.api_bytes(url).await?;
        serde_json::from_slice(&bytes).with_context(|| format!("parsing {url}"))
    }

    /// [`Net::bytes`] for small answers, which shouldn't take long in all.
    async fn api_bytes(&self, url: &str) -> Result<Vec<u8>> {
        tokio::time::timeout(TOTAL, self.bytes(url))
            .await
            .with_context(|| format!("GET {url} timed out"))?
    }

    /// JSON that never changes once it's published (a loader's profile for one version): the
    /// copy on disk when there is one, without asking the server.
    pub async fn json_once<T: DeserializeOwned>(&self, url: &str, cache: &Path) -> Result<T> {
        if let Ok(bytes) = std::fs::read(cache)
            && let Ok(v) = serde_json::from_slice(&bytes)
        {
            return Ok(v);
        }
        let bytes = self.api_bytes(url).await?;
        // Kept only if it reads: this copy is used from now on.
        let v = serde_json::from_slice(&bytes).with_context(|| format!("parsing {url}"))?;
        write_atomic(cache, &bytes)?;
        Ok(v)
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
        let bytes = match self.api_bytes(url).await {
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
        let want = d.sha1.clone().map(Sum::Sha1);
        self.fetch(&d.url, &d.path, want.as_ref()).await?;
        Ok(())
    }
}

/// Whether a reply is the rest of the file from byte `at`.
fn resumes_at(res: &reqwest::Response, at: u64) -> bool {
    res.status() == reqwest::StatusCode::PARTIAL_CONTENT
        && res
            .headers()
            .get(reqwest::header::CONTENT_RANGE)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|v| v.starts_with(&format!("bytes {at}-")))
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
pub(crate) mod tests {
    use super::*;
    use std::sync::Mutex;
    use tokio::io::AsyncReadExt;

    /// What the test server does with one request.
    pub(crate) struct Reply {
        pub status: u16,
        pub headers: Vec<(&'static str, String)>,
        pub body: Vec<u8>,
        /// Break the connection after this much of the body.
        pub cut: Option<usize>,
        /// Wait this long halfway through the body.
        pub pause: Duration,
    }

    impl Reply {
        pub(crate) fn new(status: u16, body: impl Into<Vec<u8>>) -> Self {
            Self {
                status,
                headers: Vec::new(),
                body: body.into(),
                cut: None,
                pause: Duration::ZERO,
            }
        }
    }

    /// A server that answers `(path, range header)` with `handler`; returns its address and the
    /// requests it got.
    pub(crate) async fn serve(
        handler: impl Fn(&str, Option<&str>) -> Reply + Send + Sync + 'static,
    ) -> (String, Arc<Mutex<Vec<String>>>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let (log, handler) = (seen.clone(), Arc::new(handler));
        tokio::spawn(async move {
            while let Ok((mut sock, _)) = listener.accept().await {
                let (log, handler) = (log.clone(), handler.clone());
                tokio::spawn(async move {
                    let mut head = Vec::new();
                    while !head.ends_with(b"\r\n\r\n") {
                        match sock.read_u8().await {
                            Ok(b) => head.push(b),
                            Err(_) => return,
                        }
                    }
                    let head = String::from_utf8_lossy(&head).to_ascii_lowercase();
                    let path = head.split(' ').nth(1).unwrap_or("").to_string();
                    let range = head
                        .lines()
                        .find_map(|l| l.strip_prefix("range: "))
                        .map(str::to_string);
                    log.lock().unwrap().push(match &range {
                        Some(r) => format!("{path} {r}"),
                        None => path.clone(),
                    });
                    let r = handler(&path, range.as_deref());
                    let mut top = format!(
                        "HTTP/1.1 {} X\r\ncontent-length: {}\r\nconnection: close\r\n",
                        r.status,
                        r.body.len()
                    );
                    for (k, v) in &r.headers {
                        top.push_str(&format!("{k}: {v}\r\n"));
                    }
                    top.push_str("\r\n");
                    let _ = sock.write_all(top.as_bytes()).await;
                    let end = r.cut.unwrap_or(r.body.len());
                    let half = end / 2;
                    let _ = sock.write_all(&r.body[..half]).await;
                    let _ = sock.flush().await;
                    tokio::time::sleep(r.pause).await;
                    let _ = sock.write_all(&r.body[half..end]).await;
                    let _ = sock.shutdown().await;
                });
            }
        });
        (base, seen)
    }

    pub(crate) fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("swoop-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn files(dir: &Path) -> Vec<String> {
        let mut v: Vec<String> = std::fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        v.sort();
        v
    }

    #[tokio::test]
    async fn fetch_checks_and_leaves_nothing_behind() {
        let dir = temp("fetch");
        let (base, _) = serve(|path, _| match path {
            "/a" => Reply::new(200, "hello"),
            _ => Reply::new(404, ""),
        })
        .await;
        let net = Net::new().unwrap();
        let sha1 = sha1_hex(b"hello");
        let file = dir.join("sub/a.jar");
        for want in [
            None,
            Some(Sum::Sha1(sha1.to_uppercase())),
            Some(Sum::Sha256(hex::encode(Sha256::digest(b"hello")))),
            Some(Sum::Sha512(hex::encode(Sha512::digest(b"hello")))),
        ] {
            let got = net.fetch(&format!("{base}/a"), &file, want.as_ref()).await;
            assert_eq!(got.unwrap(), sha1);
            assert_eq!(std::fs::read(&file).unwrap(), b"hello");
        }
        // A wrong file never replaces the one that's there.
        for want in [
            Sum::Sha1(sha1_hex(b"x")),
            Sum::Sha256("00".into()),
            Sum::Sha512(String::new()),
        ] {
            let e = net.fetch(&format!("{base}/a"), &file, Some(&want)).await;
            assert!(e.unwrap_err().to_string().contains("hash mismatch"));
        }
        assert!(net.fetch(&format!("{base}/b"), &file, None).await.is_err());
        assert_eq!(std::fs::read(&file).unwrap(), b"hello");
        assert_eq!(files(&dir.join("sub")), ["a.jar"]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A connection that breaks partway: the rest is asked for, and the file is whole.
    #[tokio::test]
    async fn fetch_carries_on_after_a_break() {
        let dir = temp("resume");
        let body: Vec<u8> = (0..200_000u32).map(|i| (i % 251) as u8).collect();
        let all = body.clone();
        let (base, seen) = serve(move |path, range| {
            let from = range
                .and_then(|r| r.strip_prefix("bytes=")?.strip_suffix('-')?.parse().ok())
                .unwrap_or(0usize);
            // "/plain" has no ranges: it always sends the whole file.
            if from > 0 && path == "/ranges" {
                let mut r = Reply::new(206, &all[from..]);
                let to = all.len() - 1;
                r.headers
                    .push(("content-range", format!("bytes {from}-{to}/{}", all.len())));
                r
            } else {
                let mut r = Reply::new(200, all.clone());
                r.cut = (from == 0).then_some(100_000);
                r
            }
        })
        .await;
        let net = Net::new().unwrap();
        let want = Sum::Sha1(sha1_hex(&body));
        for path in ["/ranges", "/plain"] {
            let file = dir.join("big");
            net.fetch(&format!("{base}{path}"), &file, Some(&want))
                .await
                .unwrap();
            assert!(std::fs::read(&file).unwrap() == body, "{path}");
        }
        let seen = seen.lock().unwrap().clone();
        assert_eq!(seen.len(), 4, "{seen:?}");
        assert!(seen[1].starts_with("/ranges bytes="), "{seen:?}");
        drop(seen);
        // Without a checksum nothing would notice a file that changed: never joined up.
        let e = net
            .fetch(&format!("{base}/ranges"), &dir.join("n"), None)
            .await;
        assert!(e.is_err());
        assert_eq!(files(&dir), ["big"]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A download may take longer than an API call is allowed to; one that stops arriving fails.
    #[tokio::test]
    async fn slow_downloads_finish_and_stalled_ones_fail() {
        let dir = temp("stall");
        let (base, _) = serve(|path, _| {
            let mut r = Reply::new(200, "slow but steady");
            r.pause = Duration::from_millis(if path == "/slow" { 200 } else { 5000 });
            r
        })
        .await;
        let net = Net {
            client: reqwest::Client::builder()
                .read_timeout(Duration::from_millis(600))
                .timeout(Duration::from_millis(100))
                .build()
                .unwrap(),
            parallel: 4,
        };
        let api = net.client().get(format!("{base}/slow")).send().await;
        assert!(match api {
            Ok(r) => r.bytes().await.is_err(),
            Err(_) => true,
        });
        let file = dir.join("f");
        net.fetch(&format!("{base}/slow"), &file, None)
            .await
            .unwrap();
        assert_eq!(std::fs::read(&file).unwrap(), b"slow but steady");
        let stalled = net
            .fetch(&format!("{base}/stalled"), &dir.join("g"), None)
            .await;
        assert!(stalled.is_err());
        assert_eq!(files(&dir), ["f"]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn json_caches() {
        let dir = temp("json");
        let (base, seen) = serve(|path, _| match path {
            "/html" => Reply::new(200, "<html>"),
            _ => Reply::new(200, "[1]"),
        })
        .await;
        let net = Net::new().unwrap();
        let cache = dir.join("c.json");
        let get = |path: &str| {
            let (net, url, cache) = (net.clone(), format!("{base}{path}"), cache.clone());
            async move { net.json_once::<Vec<u32>>(&url, &cache).await }
        };
        assert!(get("/html").await.is_err());
        assert!(!cache.exists(), "a page that isn't JSON isn't kept");
        std::fs::write(&cache, "cut off").unwrap();
        assert_eq!(get("/a").await.unwrap(), [1], "a broken copy is replaced");
        assert_eq!(get("/a").await.unwrap(), [1]);
        assert_eq!(*seen.lock().unwrap(), ["/html", "/a"], "asked once");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn download_all_skips_whats_there() {
        let dir = temp("all");
        let (base, seen) = serve(|path, _| match path {
            "/bad" => Reply::new(200, "not it"),
            p => Reply::new(200, p.as_bytes()),
        })
        .await;
        let net = Net::new().unwrap();
        let report: Reporter = Arc::new(|_| {});
        let d = |name: &str, sha1: Option<String>, size| Download {
            url: format!("{base}/{name}"),
            path: dir.join(name),
            sha1,
            size,
        };
        std::fs::write(dir.join("here"), "/here").unwrap();
        std::fs::write(dir.join("short"), "/sho").unwrap();
        let list = vec![
            d("here", Some(sha1_hex(b"/here")), None),
            d("short", Some(sha1_hex(b"/short")), Some(6)),
            d("new", None, None),
            d("new", None, None),
        ];
        net.download_all(list, &report).await.unwrap();
        let mut got = seen.lock().unwrap().clone();
        got.sort();
        assert_eq!(got, ["/new", "/short"]);
        assert_eq!(std::fs::read(dir.join("short")).unwrap(), b"/short");
        let bad = vec![d("bad", Some(sha1_hex(b"it")), None)];
        assert!(net.download_all(bad, &report).await.is_err());
        assert!(!dir.join("bad").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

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
