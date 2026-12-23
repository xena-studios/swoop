package com.swoopclient.common.cosmetics;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.swoopclient.common.net.Http;

import java.io.File;
import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class RemoteCosmeticsTest {
	static final String API = "https://api.example.test";
	static final String A = "069a79f444e94726a5befca90e38aaf5";
	static final String B = "853c80ef3c3749fdaa49938b674adae6";
	static final String A_DASHED = "069A79F4-44E9-4726-A5BE-FCA90E38AAF5";
	static final byte[] PNG = "not really a png, but bytes".getBytes(Charset.forName("UTF-8"));
	static final String HASH = RemoteCosmetics.sha256(PNG);

	@TempDir
	File tmp;

	/** Answers by URL; records every request. */
	static final class FakeHttp implements Http {
		final List<String> urls = new ArrayList<String>();
		final List<Map<String, String>> headers = new ArrayList<Map<String, String>>();
		final Map<String, Response> byUrl = new HashMap<String, Response>();
		Response lookup;
		boolean offline;

		@Override
		public Response get(String url, Map<String, String> h) throws IOException {
			urls.add(url);
			headers.add(new HashMap<String, String>(h));
			if (offline) {
				throw new IOException("offline");
			}
			Response r = byUrl.get(url);
			if (r != null) {
				return r;
			}
			if (url.contains("/v1/players/cosmetics") && lookup != null) {
				return lookup;
			}
			return new Response(404, null, null);
		}

		int lookups() {
			int n = 0;
			for (String u : urls) {
				if (u.contains("/v1/players/cosmetics")) {
					n++;
				}
			}
			return n;
		}
	}

	static Http.Response json(String body, String etag) {
		Map<String, String> h = new HashMap<String, String>();
		if (etag != null) {
			h.put("ETag", etag);
		}
		return new Http.Response(200, h, body.getBytes(Charset.forName("UTF-8")));
	}

	static String answer(String textureUrl) {
		return "{\"players\":{\"" + A + "\":{\"badge\":true,\"equipped\":{\"cape\":\"cape-alabaster\"}}},"
				+ "\"items\":{\"cape-alabaster\":{\"kind\":\"cape\",\"texture\":\"" + textureUrl + "\"}}}";
	}

	@Test
	void looksUpInSortedCanonicalBatches() {
		FakeHttp http = new FakeHttp();
		http.lookup = json(answer(API + "/v1/cosmetics/assets/" + HASH + ".png"), "\"e1\"");
		RemoteCosmetics rc = new RemoteCosmetics(API + "/", tmp, http);
		rc.seen(Arrays.asList(B, A_DASHED, "not-a-uuid", A, null), 0);
		assertNull(rc.get(A));
		rc.pump(0);
		assertEquals(Collections.singletonList(API + "/v1/players/cosmetics?uuids=" + A + "," + B), http.urls);
		PlayerCosmetics a = rc.get(A_DASHED);
		assertTrue(a.badge());
		assertEquals("cape-alabaster", a.equipped("cape"));
		assertEquals("cape", rc.kind("cape-alabaster"));
		// B wasn't listed: known, with nothing to show.
		assertSame(PlayerCosmetics.NONE, rc.get(B));
		assertEquals(1, rc.generation());
	}

	@Test
	void batchesAreAtMost64AndOneASecond() {
		FakeHttp http = new FakeHttp();
		http.lookup = json("{}", null);
		RemoteCosmetics rc = new RemoteCosmetics(API, tmp, http);
		List<String> many = new ArrayList<String>();
		for (int i = 0; i < 100; i++) {
			many.add(String.format("%032x", i));
		}
		rc.seen(many, 0);
		rc.pump(0);
		assertEquals(1, http.lookups());
		String first = http.urls.get(0);
		assertEquals(64, first.substring(first.indexOf('=') + 1).split(",").length);
		assertTrue(first.endsWith(String.format("%032x", 63)));
		rc.pump(500);
		assertEquals(1, http.lookups());
		rc.pump(1000);
		assertEquals(2, http.lookups());
		assertEquals(36, http.urls.get(1).substring(http.urls.get(1).indexOf('=') + 1).split(",").length);
		// Everyone is fresh now: nothing more to ask for five minutes.
		rc.pump(5000);
		assertEquals(2, http.lookups());
	}

	@Test
	void sendsTheEtagBackAndKeepsAnswersOn304() {
		FakeHttp http = new FakeHttp();
		http.lookup = json(answer(API + "/v1/cosmetics/assets/" + HASH + ".png"), "\"e1\"");
		RemoteCosmetics rc = new RemoteCosmetics(API, tmp, http);
		rc.seen(Arrays.asList(A), 0);
		rc.pump(0);
		assertNull(http.headers.get(0).get("If-None-Match"));
		http.lookup = new Http.Response(304, null, null);
		long later = RemoteCosmetics.FRESH_MS + 10;
		rc.seen(Arrays.asList(A), later);
		rc.pump(later);
		assertEquals("\"e1\"", http.headers.get(1).get("If-None-Match"));
		assertTrue(rc.get(A).badge());
		// The 304 made them fresh again.
		rc.pump(later + 2000);
		assertEquals(2, http.lookups());
	}

	@Test
	void waitsAMinuteAfterAFailure() {
		FakeHttp http = new FakeHttp();
		http.offline = true;
		RemoteCosmetics rc = new RemoteCosmetics(API, tmp, http);
		rc.seen(Arrays.asList(A), 0);
		rc.pump(0);
		rc.pump(2000);
		rc.pump(59000);
		assertEquals(1, http.lookups());
		assertNull(rc.get(A));
		http.offline = false;
		http.lookup = new Http.Response(429, Collections.singletonMap("Retry-After", "120"), null);
		rc.pump(60000);
		assertEquals(2, http.lookups());
		rc.pump(60000 + 61000);
		assertEquals(2, http.lookups());
		http.lookup = new Http.Response(503, null, null);
		rc.pump(60000 + 120000);
		assertEquals(3, http.lookups());
		rc.pump(60000 + 120000 + 30000);
		assertEquals(3, http.lookups());
	}

	@Test
	void downloadsTexturesOnceAndChecksTheirHash() throws IOException {
		String url = API + "/v1/cosmetics/assets/" + HASH + ".png";
		FakeHttp http = new FakeHttp();
		http.lookup = json(answer(url), null);
		http.byUrl.put(url, new Http.Response(200, null, PNG));
		RemoteCosmetics rc = new RemoteCosmetics(API, tmp, http);
		rc.seen(Arrays.asList(A), 0);
		rc.pump(0);
		assertNull(rc.texture("cape-alabaster"));
		int gen = rc.generation();
		rc.pump(10);
		File f = rc.texture("cape-alabaster");
		assertNotNull(f);
		assertEquals(HASH + ".png", f.getName());
		assertArrayEquals(PNG, Files.readAllBytes(f.toPath()));
		assertTrue(rc.generation() > gen);
		rc.pump(20);
		int downloads = Collections.frequency(http.urls, url);
		assertEquals(1, downloads);

		// A fresh client finds the file on disk and doesn't download it again.
		FakeHttp http2 = new FakeHttp();
		http2.lookup = json(answer(url), null);
		RemoteCosmetics again = new RemoteCosmetics(API, tmp, http2);
		again.seen(Arrays.asList(A), 0);
		again.pump(0);
		again.texture("cape-alabaster");
		again.pump(10);
		assertNotNull(again.texture("cape-alabaster"));
		assertFalse(http2.urls.contains(url));
	}

	@Test
	void refusesTexturesThatDontMatchOrComeFromElsewhere() {
		String wrong = API + "/v1/cosmetics/assets/" + HASH + ".png";
		String elsewhere = "https://evil.example/v1/cosmetics/assets/" + HASH + ".png";
		FakeHttp http = new FakeHttp();
		http.byUrl.put(wrong, new Http.Response(200, null, "other bytes".getBytes(Charset.forName("UTF-8"))));
		http.byUrl.put(elsewhere, new Http.Response(200, null, PNG));

		http.lookup = json(answer(wrong), null);
		RemoteCosmetics rc = new RemoteCosmetics(API, tmp, http);
		rc.seen(Arrays.asList(A), 0);
		rc.pump(0);
		rc.texture("cape-alabaster");
		rc.pump(10);
		assertNull(rc.texture("cape-alabaster"));
		assertFalse(new File(tmp, HASH + ".png").exists());

		FakeHttp http2 = new FakeHttp();
		http2.byUrl.putAll(http.byUrl);
		http2.lookup = json(answer(elsewhere), null);
		RemoteCosmetics rc2 = new RemoteCosmetics(API, tmp, http2);
		rc2.seen(Arrays.asList(A), 0);
		rc2.pump(0);
		rc2.texture("cape-alabaster");
		rc2.pump(10);
		assertNull(rc2.texture("cape-alabaster"));
		assertFalse(http2.urls.contains(elsewhere));

		assertFalse(new RemoteCosmetics("file:///tmp", tmp, http).allowed("file:///tmp/x.png"));
		assertNull(RemoteCosmetics.hashOf(API + "/v1/cosmetics/assets/abc.png"));
		assertEquals(HASH, RemoteCosmetics.hashOf(API + "/a/" + HASH + ".png?v=1"));
	}

	@Test
	void canonicalUuids() {
		assertEquals(A, RemoteCosmetics.canonical(A_DASHED));
		assertNull(RemoteCosmetics.canonical("Notch"));
		assertNull(RemoteCosmetics.canonical(null));
		assertNull(RemoteCosmetics.canonical(A + "0"));
	}
}
