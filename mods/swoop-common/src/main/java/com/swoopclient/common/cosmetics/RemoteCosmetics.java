package com.swoopclient.common.cosmetics;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.swoopclient.common.AtomicFiles;
import com.swoopclient.common.SafeJson;
import com.swoopclient.common.net.Http;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.Charset;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Other players' cosmetics and badges from Swoop's public lookup
 * ({@code GET /v1/players/cosmetics?uuids=...}, docs/swoop-api.md "Other players").
 *
 * <p>The game says which players it can see ({@link #seen}); the work happens in {@link #pump},
 * which {@link #start()} runs on a daemon thread (tests call it directly with their own clock).
 * Lookups go in sorted batches of up to {@value #BATCH}, at most one a second; answers are kept
 * {@value #FRESH_MS} ms, and each batch's ETag is sent back as {@code If-None-Match}. Textures are
 * fetched once, checked against the hash in their address, and kept on disk as
 * {@code <sha256>.png}. After a failure (offline, 429, 5xx) nothing is asked for a minute. Every
 * method the game calls from its own threads only reads memory.
 */
public final class RemoteCosmetics {
	public static final int BATCH = 64;
	public static final long REQUEST_EVERY_MS = 1000;
	public static final long FRESH_MS = 5 * 60 * 1000;
	public static final long BACKOFF_MS = 60 * 1000;
	/** The longest wait a Retry-After can ask for. */
	public static final long MAX_BACKOFF_MS = 10 * 60 * 1000;
	public static final int MAX_TEXTURE_BYTES = 512 * 1024;
	/** Lookup answers are small; anything over this is refused. */
	public static final int MAX_ANSWER_BYTES = 256 * 1024;
	/** Players not seen for this long are forgotten. */
	static final long FORGET_MS = 30 * 60 * 1000;
	/** Most players kept and asked about at once: past it, the ones seen longest ago go first. */
	public static final int MAX_PLAYERS = 512;
	/** Most items and textures remembered. */
	static final int MAX_ITEMS = 2048;
	static final int MAX_ETAGS = 64;
	static final int TEXTURES_PER_PUMP = 4;

	private static final Pattern HEX_32 = Pattern.compile("[0-9a-f]{32}");
	private static final Pattern TEXTURE_FILE = Pattern.compile("([0-9a-f]{64})\\.png");
	private static final Charset UTF8 = Charset.forName("UTF-8");

	private final String apiBase;
	private final File cacheDir;
	private final Http http;
	private final Object lock = new Object();

	/** What the lookup answered; only for players in {@link #wanted}. Keyed by UUID: drawing asks every frame. */
	private final Map<UUID, Entry> players = new HashMap<UUID, Entry>();
	/** uuid -> when the game last said it sees them. */
	private final Map<UUID, Long> wanted = new LinkedHashMap<UUID, Long>(16, 0.75f, true) {
		@Override
		protected boolean removeEldestEntry(Map.Entry<UUID, Long> eldest) {
			if (size() <= MAX_PLAYERS) {
				return false;
			}
			players.remove(eldest.getKey());
			return true;
		}
	};
	private final Map<String, String> etags = bounded(MAX_ETAGS);
	private final Map<String, Item> items = new LinkedHashMap<String, Item>(16, 0.75f, true) {
		@Override
		protected boolean removeEldestEntry(Map.Entry<String, Item> eldest) {
			if (size() <= MAX_ITEMS) {
				return false;
			}
			etags.clear(); // a 304 wouldn't bring the item back
			return true;
		}
	};
	/** Textures known good on disk, by hash. */
	private final Set<String> verified = Collections.newSetFromMap(RemoteCosmetics.<Boolean>bounded(MAX_ITEMS));
	/** Hashes waiting to download -> the item's address. */
	private final Map<String, String> pendingTextures = bounded(MAX_ITEMS);
	/** Hashes whose download failed -> when to try again. */
	private final Map<String, Long> textureRetry = bounded(MAX_ITEMS);
	private long nextRequestAt = Long.MIN_VALUE;
	private long backoffUntil = Long.MIN_VALUE;
	private volatile int generation;
	private volatile Thread thread;

	private static final class Entry {
		final PlayerCosmetics value;
		long fetchedAt;

		Entry(PlayerCosmetics value, long fetchedAt) {
			this.value = value;
			this.fetchedAt = fetchedAt;
		}
	}

	private static final class Item {
		final String kind;
		final String url;
		/** The texture's SHA-256 from its address, or null when it has none (or a bad one). */
		final String hash;

		Item(String kind, String url, String hash) {
			this.kind = kind;
			this.url = url;
			this.hash = hash;
		}
	}

	/** A map that forgets its least recently used entry past {@code max}. */
	private static <V> Map<String, V> bounded(final int max) {
		return new LinkedHashMap<String, V>(16, 0.75f, true) {
			@Override
			protected boolean removeEldestEntry(Map.Entry<String, V> eldest) {
				return size() > max;
			}
		};
	}

	/**
	 * @param apiBase  Swoop's API, e.g. {@code https://api.swoopclient.com}
	 * @param cacheDir where textures are kept ({@code <game dir>/swoop/cache/cosmetics})
	 */
	public RemoteCosmetics(String apiBase, File cacheDir, Http http) {
		String base = apiBase == null ? "" : apiBase.trim();
		while (base.endsWith("/")) {
			base = base.substring(0, base.length() - 1);
		}
		this.apiBase = base;
		this.cacheDir = cacheDir;
		this.http = http;
	}

	/** The UUID as the API writes it (32 lowercase hex characters), or null if it isn't one. */
	public static String canonical(String uuid) {
		if (uuid == null) {
			return null;
		}
		String u = uuid.replace("-", "").trim().toLowerCase(Locale.ROOT);
		return HEX_32.matcher(u).matches() ? u : null;
	}

	/** A UUID with or without dashes, or null if it isn't one. */
	public static UUID uuid(String text) {
		String c = canonical(text);
		return c == null ? null : new UUID(Long.parseUnsignedLong(c.substring(0, 16), 16), Long.parseUnsignedLong(c.substring(16), 16));
	}

	// ---------- Called by the game (memory only) ----------

	/**
	 * The players in view, the most important first. Unknown and stale ones are looked up on the
	 * next pump; past {@link #MAX_PLAYERS} the rest of the list is left out.
	 */
	public void seen(Collection<UUID> uuids, long nowMs) {
		if (uuids == null) {
			return;
		}
		synchronized (lock) {
			int n = 0;
			for (UUID u : uuids) {
				if (u == null) {
					continue;
				}
				Long before = wanted.put(u, nowMs);
				if ((before == null || before != nowMs) && ++n == MAX_PLAYERS) {
					return;
				}
			}
		}
	}

	/** Nothing drawn needs the lookup now: forgets the players, so nobody is asked about. */
	public void forgetPlayers() {
		synchronized (lock) {
			if (!wanted.isEmpty()) {
				wanted.clear();
				players.clear();
				pendingTextures.clear();
				generation++;
			}
		}
	}

	/** What the lookup said about this player: null until it has answered. */
	public PlayerCosmetics get(UUID uuid) {
		if (uuid == null) {
			return null;
		}
		synchronized (lock) {
			Entry e = players.get(uuid);
			return e == null ? null : e.value;
		}
	}

	/** The item's kind ({@code cape}, {@code wings}, ...) from the lookup, or null. */
	public String kind(String itemId) {
		synchronized (lock) {
			Item i = itemId == null ? null : items.get(itemId);
			return i == null ? null : i.kind;
		}
	}

	/**
	 * The item's texture on disk, or null while it downloads (or when it has none). Asking for
	 * one that isn't there yet queues its download.
	 */
	public File texture(String itemId) {
		synchronized (lock) {
			Item i = itemId == null ? null : items.get(itemId);
			if (i == null || i.hash == null) {
				return null;
			}
			if (verified.contains(i.hash)) {
				return file(i.hash);
			}
			if (!pendingTextures.containsKey(i.hash)) {
				pendingTextures.put(i.hash, i.url);
			}
			return null;
		}
	}

	/** Goes up whenever a player's cosmetics or a texture changes. */
	public int generation() {
		return generation;
	}

	// ---------- The work ----------

	/** Runs {@link #pump} on a daemon thread until {@link #stop()}. */
	public void start() {
		if (thread != null) {
			return;
		}
		Thread t = new Thread(new Runnable() {
			@Override
			public void run() {
				while (!Thread.currentThread().isInterrupted()) {
					try {
						pump(System.currentTimeMillis());
						Thread.sleep(250);
					} catch (InterruptedException e) {
						return;
					} catch (RuntimeException e) {
						// Never let a bad answer end the thread.
					}
				}
			}
		}, "Swoop cosmetics");
		t.setDaemon(true);
		thread = t;
		t.start();
	}

	public void stop() {
		Thread t = thread;
		thread = null;
		if (t != null) {
			t.interrupt();
		}
	}

	/**
	 * One round of work: at most one lookup (if one is due) and a few texture downloads.
	 * Blocks on the network; never call it from the game's threads.
	 */
	public void pump(long nowMs) {
		lookup(nowMs);
		downloadTextures(nowMs);
	}

	private void lookup(long nowMs) {
		List<UUID> batch;
		String key;
		String etag;
		synchronized (lock) {
			forget(nowMs);
			if (nowMs < backoffUntil || nowMs < nextRequestAt) {
				return;
			}
			TreeSet<String> due = new TreeSet<String>();
			for (UUID u : wanted.keySet()) {
				Entry e = players.get(u);
				if (e == null || nowMs - e.fetchedAt >= FRESH_MS) {
					due.add(canonical(u.toString()));
				}
			}
			if (due.isEmpty()) {
				return;
			}
			batch = new ArrayList<UUID>(BATCH);
			StringBuilder joined = new StringBuilder();
			// A 304 only helps when every player in the batch is still remembered.
			boolean allKnown = true;
			for (String text : due) {
				UUID u = uuid(text);
				batch.add(u);
				joined.append(joined.length() > 0 ? "," : "").append(text);
				allKnown &= players.containsKey(u);
				if (batch.size() == BATCH) {
					break;
				}
			}
			key = joined.toString();
			etag = allKnown ? etags.get(key) : null;
			nextRequestAt = nowMs + REQUEST_EVERY_MS;
		}
		Map<String, String> headers = new HashMap<String, String>();
		if (etag != null) {
			headers.put("If-None-Match", etag);
		}
		Http.Response res;
		try {
			res = http.get(apiBase + "/v1/players/cosmetics?uuids=" + key, headers);
		} catch (IOException e) {
			fail(nowMs, null);
			return;
		} catch (RuntimeException e) {
			fail(nowMs, null);
			return;
		}
		if (res.status == 304) {
			synchronized (lock) {
				for (UUID u : batch) {
					Entry e = players.get(u);
					if (e != null) {
						e.fetchedAt = nowMs;
					}
				}
			}
			return;
		}
		if (res.status != 200 || res.body.length > MAX_ANSWER_BYTES) {
			fail(nowMs, res);
			return;
		}
		JsonElement root = SafeJson.parse(new String(res.body, UTF8), MAX_ANSWER_BYTES);
		if (root == null || !root.isJsonObject()) {
			fail(nowMs, null);
			return;
		}
		apply(batch, key, root.getAsJsonObject(), res.header("etag"), nowMs);
	}

	private void apply(List<UUID> batch, String key, JsonObject root, String etag, long nowMs) {
		Map<UUID, PlayerCosmetics> answered = new HashMap<UUID, PlayerCosmetics>();
		JsonObject ps = object(root, "players");
		if (ps != null) {
			for (Map.Entry<String, JsonElement> e : ps.entrySet()) {
				UUID u = uuid(e.getKey());
				if (u == null || !e.getValue().isJsonObject()) {
					continue;
				}
				JsonObject p = e.getValue().getAsJsonObject();
				answered.put(u, new PlayerCosmetics(bool(p.get("badge")), strings(object(p, "equipped"))));
			}
		}
		Map<String, Item> newItems = new HashMap<String, Item>();
		JsonObject is = object(root, "items");
		if (is != null) {
			for (Map.Entry<String, JsonElement> e : is.entrySet()) {
				if (!e.getValue().isJsonObject()) {
					continue;
				}
				JsonObject i = e.getValue().getAsJsonObject();
				String url = string(i.get("texture"));
				newItems.put(e.getKey(), new Item(string(i.get("kind")), url, hashOf(url)));
			}
		}
		synchronized (lock) {
			boolean changed = false;
			for (UUID u : batch) {
				if (!wanted.containsKey(u)) {
					continue; // forgotten while the answer was on its way
				}
				PlayerCosmetics v = answered.containsKey(u) ? answered.get(u) : PlayerCosmetics.NONE;
				Entry old = players.get(u);
				if (old == null || !old.value.equals(v)) {
					changed = true;
				}
				players.put(u, new Entry(v, nowMs));
			}
			for (Map.Entry<String, Item> e : newItems.entrySet()) {
				Item old = items.get(e.getKey());
				if (old == null || !same(old.hash, e.getValue().hash)) {
					changed = true;
				}
				items.put(e.getKey(), e.getValue());
			}
			if (etag != null && !etag.isEmpty()) {
				etags.put(key, etag);
			} else {
				etags.remove(key);
			}
			if (changed) {
				generation++;
			}
		}
	}

	private void fail(long nowMs, Http.Response res) {
		long wait = BACKOFF_MS;
		if (res != null && res.status == 429) {
			String retry = res.header("retry-after");
			try {
				if (retry != null) {
					wait = Math.max(wait, Math.min(MAX_BACKOFF_MS, Long.parseLong(retry.trim()) * 1000));
				}
			} catch (NumberFormatException e) {
				// keep the minute
			}
		}
		synchronized (lock) {
			backoffUntil = nowMs + wait;
		}
	}

	private void downloadTextures(long nowMs) {
		for (int n = 0; n < TEXTURES_PER_PUMP; n++) {
			String hash;
			String url;
			synchronized (lock) {
				hash = null;
				url = null;
				Iterator<Map.Entry<String, String>> it = pendingTextures.entrySet().iterator();
				while (it.hasNext()) {
					Map.Entry<String, String> e = it.next();
					Long retry = textureRetry.get(e.getKey());
					if (retry != null && nowMs < retry) {
						continue;
					}
					hash = e.getKey();
					url = e.getValue();
					it.remove();
					break;
				}
			}
			if (hash == null) {
				return;
			}
			boolean ok = fetchTexture(hash, url);
			synchronized (lock) {
				if (ok) {
					verified.add(hash);
					textureRetry.remove(hash);
					generation++;
				} else {
					textureRetry.put(hash, nowMs + BACKOFF_MS);
				}
			}
		}
	}

	/** Puts the texture on disk (or finds it there already), checked against its hash. */
	private boolean fetchTexture(String hash, String url) {
		File target = file(hash);
		if (target.isFile() && target.length() <= MAX_TEXTURE_BYTES) {
			try {
				if (hash.equals(sha256(readAll(target)))) {
					return true;
				}
			} catch (IOException e) {
				// fetch it again
			}
		}
		if (!allowed(url) || !hash.equals(hashOf(url))) {
			return false;
		}
		try {
			Http.Response res = http.get(url, new HashMap<String, String>());
			if (res.status != 200 || res.body.length == 0 || res.body.length > MAX_TEXTURE_BYTES
					|| !hash.equals(sha256(res.body))) {
				return false;
			}
			if (!cacheDir.isDirectory() && !cacheDir.mkdirs()) {
				return false;
			}
			File tmp = new File(cacheDir, hash + ".png.part");
			OutputStream out = new FileOutputStream(tmp);
			try {
				out.write(res.body);
			} finally {
				out.close();
			}
			AtomicFiles.replace(tmp, target);
			return true;
		} catch (IOException e) {
			return false;
		} catch (RuntimeException e) {
			return false;
		}
	}

	/** Only textures served by the configured API itself, over HTTP(S). */
	boolean allowed(String url) {
		if (url == null || apiBase.isEmpty()) {
			return false;
		}
		String lower = apiBase.toLowerCase(Locale.ROOT);
		if (!lower.startsWith("https://") && !lower.startsWith("http://")) {
			return false;
		}
		return url.startsWith(apiBase + "/") && !url.contains("..") && !url.contains("@");
	}

	private File file(String hash) {
		return new File(cacheDir, hash + ".png");
	}

	private void forget(long nowMs) {
		Iterator<Map.Entry<UUID, Long>> it = wanted.entrySet().iterator();
		while (it.hasNext()) {
			Map.Entry<UUID, Long> e = it.next();
			if (nowMs - e.getValue() > FORGET_MS) {
				players.remove(e.getKey());
				it.remove();
			}
		}
	}

	// ---------- Helpers ----------

	/** The SHA-256 named by a texture address ({@code .../<sha256>.png}), or null. */
	static String hashOf(String url) {
		if (url == null) {
			return null;
		}
		int q = url.indexOf('?');
		String path = q < 0 ? url : url.substring(0, q);
		String name = path.substring(path.lastIndexOf('/') + 1);
		Matcher m = TEXTURE_FILE.matcher(name);
		return m.matches() ? m.group(1) : null;
	}

	static String sha256(byte[] data) {
		try {
			byte[] d = MessageDigest.getInstance("SHA-256").digest(data);
			StringBuilder b = new StringBuilder(64);
			for (byte x : d) {
				b.append(String.format("%02x", x & 0xff));
			}
			return b.toString();
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	private static byte[] readAll(File f) throws IOException {
		InputStream in = new java.io.FileInputStream(f);
		try {
			java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
			byte[] buf = new byte[8192];
			int n;
			while ((n = in.read(buf)) != -1) {
				out.write(buf, 0, n);
			}
			return out.toByteArray();
		} finally {
			in.close();
		}
	}

	private static boolean same(String a, String b) {
		return a == null ? b == null : a.equals(b);
	}

	private static JsonObject object(JsonObject o, String key) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonObject() ? e.getAsJsonObject() : null;
	}

	private static String string(JsonElement e) {
		return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isString() ? e.getAsString() : null;
	}

	private static boolean bool(JsonElement e) {
		return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isBoolean() && e.getAsBoolean();
	}

	private static Map<String, String> strings(JsonObject o) {
		Map<String, String> out = new LinkedHashMap<String, String>();
		if (o == null) {
			return out;
		}
		for (Map.Entry<String, JsonElement> e : o.entrySet()) {
			String v = string(e.getValue());
			if (v != null && !v.isEmpty()) {
				out.put(e.getKey(), v);
			}
		}
		return out;
	}
}
