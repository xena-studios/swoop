package com.swoopclient.beacon;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class ProxyPolicyTest {
	private static byte[] utf8(String s) {
		return s.getBytes(StandardCharsets.UTF_8);
	}

	private static String text(byte[] b) {
		return new String(b, StandardCharsets.UTF_8);
	}

	@Test
	void onlyPoliciesAreCaught() {
		assertNull(ProxyPolicy.parse("lobby", ServerMessages.notify("Hi", "", 5)));
		assertNull(ProxyPolicy.parse("lobby", ServerMessages.waypointClear()));
		assertNull(ProxyPolicy.parse("lobby", utf8("{not json")));
		assertNull(ProxyPolicy.parse("lobby", null));
		char[] deep = new char[100000];
		Arrays.fill(deep, '[');
		assertNull(ProxyPolicy.parse("lobby", utf8(new String(deep))));
	}

	@Test
	void backendAndProxyPoliciesAreMerged() {
		ProxyPolicy.Backend b = ProxyPolicy.parse("bedwars", ServerMessages.policy(Arrays.asList("minimap", "zoom"), "Bedwars"));
		assertEquals(Arrays.asList("minimap", "zoom"), b.disabled);
		assertEquals("Bedwars", b.profile);

		assertEquals("{\"v\":1,\"type\":\"policy\",\"profile\":\"Proxy\",\"disabled\":[\"freelook\",\"minimap\",\"zoom\"]}",
				text(ProxyPolicy.merged(Arrays.asList("freelook", "minimap"), "Proxy", b, "bedwars")));
		// No proxy hint: the backend's is kept.
		assertEquals("{\"v\":1,\"type\":\"policy\",\"profile\":\"Bedwars\",\"disabled\":[\"minimap\",\"zoom\"]}",
				text(ProxyPolicy.merged(Collections.<String>emptyList(), null, b, "bedwars")));
		// Moved to another backend: the old backend's policy no longer applies.
		assertEquals("{\"v\":1,\"type\":\"policy\",\"disabled\":[\"freelook\"]}",
				text(ProxyPolicy.merged(Arrays.asList("freelook"), null, b, "lobby")));
	}
}
