package com.swoopclient.beacon;

import com.swoopclient.common.serverapi.SwoopProtocol;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** What the beacon sends is exactly what the Swoop client reads. */
class ServerMessagesTest {
	@Test
	void policyRoundTrips() {
		byte[] msg = ServerMessages.policy(Arrays.asList("zoom", "Bad Id", "fullbright", "perf.fastfont"));
		assertEquals("{\"v\":1,\"type\":\"policy\",\"disabled\":[\"zoom\",\"fullbright\",\"perf.fastfont\"]}",
				new String(msg, StandardCharsets.UTF_8));
		SwoopProtocol.Message m = SwoopProtocol.decode(msg);
		assertEquals("policy", m.type);
		assertEquals(Arrays.asList("zoom", "fullbright", "perf.fastfont"), Arrays.asList(m.disabled.toArray()));
		assertTrue(SwoopProtocol.decode(ServerMessages.policy(Collections.<String>emptyList())).disabled.isEmpty());
	}

	@Test
	void notifyRoundTrips() {
		SwoopProtocol.Message m = SwoopProtocol.decode(ServerMessages.notify("Event \"soon\"", "Arena opens in 5 min", 7.5));
		assertEquals("notify", m.type);
		assertEquals("Event \"soon\"", m.notification.title);
		assertEquals("Arena opens in 5 min", m.notification.text);
		assertEquals(7.5, m.notification.seconds, 0.001);
	}

	@Test
	void recognisesHello() {
		assertTrue(ServerMessages.isHello(SwoopProtocol.hello("0.1", "1.8.9", Arrays.asList("zoom"))));
		assertFalse(ServerMessages.isHello("{\"v\":1,\"type\":\"policy\"}".getBytes(StandardCharsets.UTF_8)));
	}

	@Test
	void policyCanSuggestAProfile() {
		assertEquals("Bedwars", com.swoopclient.common.serverapi.SwoopProtocol.decode(
				ServerMessages.policy(java.util.Arrays.asList("zoom"), "Bedwars")).profile);
		org.junit.jupiter.api.Assertions.assertNull(com.swoopclient.common.serverapi.SwoopProtocol.decode(
				ServerMessages.policy(java.util.Arrays.asList("zoom"), " ")).profile);
	}
}
