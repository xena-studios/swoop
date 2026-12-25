package com.swoopclient.common.social;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.swoopclient.common.cosmetics.RemoteCosmetics;
import com.swoopclient.common.net.Http;

import java.io.File;
import java.nio.charset.Charset;
import java.util.Arrays;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class SwoopSocialTest {
	static final String ME = "069a79f444e94726a5befca90e38aaf5";
	static final String ROOK = "853c80ef3c3749fdaa49938b674adae6";
	static final String OPTED_OUT = "11111111111111111111111111111111";
	static final String STRANGER = "22222222222222222222222222222222";
	static final String USER = "33333333333333333333333333333333";

	@TempDir
	File tmp;

	static UUID id(String text) {
		return RemoteCosmetics.uuid(text);
	}

	static Http answering(final String json) {
		return new Http() {
			@Override
			public Response get(String url, Map<String, String> headers) {
				return new Response(200, null, json.getBytes(Charset.forName("UTF-8")));
			}
		};
	}

	@Test
	void badges() {
		RemoteCosmetics remote = new RemoteCosmetics("https://api.example.test", tmp, answering(
				"{\"players\":{\"" + USER + "\":{\"badge\":true,\"equipped\":{}},\"" + OPTED_OUT
						+ "\":{\"badge\":false,\"equipped\":{\"cape\":\"cape-alabaster\"}}}}"));
		BridgeClient bridge = new BridgeClient(tmp, "test");
		SwoopSocial s = new SwoopSocial(remote, bridge);
		bridge.offer(SocialEvent.welcome(new Friend(ME, "Ada", "online", null),
				Arrays.asList(new Friend(ROOK, "Rook", "online", null), new Friend(OPTED_OUT, "Shy", "online", null))));
		s.tick(0);

		// Before the lookup answers: your friends, and not you (yours may be off).
		assertFalse(s.badge(id(ME)));
		assertTrue(s.badge(id(ROOK)));
		assertTrue(s.badge(id(OPTED_OUT)));
		assertFalse(s.badge(id(USER)));
		assertFalse(s.badge(null));
		assertNull(s.cosmetics(id(USER)));

		s.seen(Arrays.asList(id(ME), id(ROOK), id(OPTED_OUT), id(STRANGER), id(USER)), 0);
		remote.pump(0);
		assertTrue(s.badge(id(USER)));
		// The lookup lists them without a badge: they turned it off, friend or not.
		assertFalse(s.badge(id(OPTED_OUT)));
		assertEquals("cape-alabaster", s.cosmetics(id(OPTED_OUT)).equipped("cape"));
		// Not listed: friends keep it. You turned yours off, and strangers don't get one.
		assertTrue(s.badge(id(ROOK)));
		assertFalse(s.badge(id(ME)));
		assertFalse(s.badge(id(STRANGER)));
	}

	@Test
	void yourOwnBadgeFollowsTheLookup() {
		RemoteCosmetics remote = new RemoteCosmetics("https://api.example.test", tmp,
				answering("{\"players\":{\"" + ME + "\":{\"badge\":true,\"equipped\":{}}}}"));
		SwoopSocial s = new SwoopSocial(remote, null);
		assertFalse(s.badge(id(ME)));
		s.seen(Collections.singletonList(id(ME)), 0);
		remote.pump(0);
		assertTrue(s.badge(id(ME)));
	}

	@Test
	void friendsEmotesPlay() {
		BridgeClient bridge = new BridgeClient(tmp, "test");
		SwoopSocial s = new SwoopSocial(new RemoteCosmetics("https://api.example.test", tmp, answering("{}")), bridge);
		bridge.offer(SocialEvent.parse(new com.google.gson.JsonParser().parse(
				"{\"type\":\"emote\",\"uuid\":\"" + ROOK + "\",\"id\":\"wave\"}").getAsJsonObject()));
		// One this version doesn't know (a newer Swoop's) is left out.
		bridge.offer(SocialEvent.emote(USER, "moonwalk"));
		s.tick(1000);
		assertTrue(s.emotes().isPlaying(id(ROOK)));
		assertFalse(s.emotes().isPlaying(id(USER)));
		assertNull(s.nextToast());
		// Yours plays without the launcher too, just not for anyone else.
		assertTrue(s.emote(id(ME), com.swoopclient.common.emote.Emote.CLAP, 1000));
		assertTrue(s.emotes().isPlaying(id(ME)));
	}

	@Test
	void friendToastsAndNoBridge() {
		BridgeClient bridge = new BridgeClient(tmp, "test");
		SwoopSocial s = new SwoopSocial(new RemoteCosmetics("https://api.example.test", tmp, answering("{}")), bridge);
		bridge.offer(SocialEvent.welcome(null, Collections.<Friend>emptyList()));
		bridge.offer(SocialEvent.invite("inv_1", ROOK, "Rook", "pvp.example.net", 0));
		s.tick(0);
		Toast t = s.nextToast();
		assertEquals("inv_1", t.inviteId());
		assertNull(s.nextToast());
		assertTrue(s.friends().all().isEmpty());
		assertFalse(s.bridged());

		final String[] failed = new String[1];
		new SwoopSocial(new RemoteCosmetics("https://api.example.test", tmp, answering("{}")), null)
				.acceptInvite("inv_1", new JoinHandler() {
					@Override
					public void join(String server) {
					}

					@Override
					public void failed(String message) {
						failed[0] = message;
					}
				});
		assertEquals(BridgeClient.NO_LAUNCHER, failed[0]);
	}

	@Test
	void apiBase() {
		BridgeFile bf = BridgeFile.parse("{\"version\":1,\"port\":5,\"token\":\"0123456789abcdef0123456789abcdef\",\"api\":\"http://localhost:8790\"}");
		assertEquals("http://localhost:8790", SwoopSocial.apiBase(bf, "https://other.example"));
		assertEquals("https://other.example", SwoopSocial.apiBase(null, "https://other.example"));
		assertEquals(SwoopSocial.DEFAULT_API, SwoopSocial.apiBase(null, "ftp://x"));
		assertEquals(SwoopSocial.DEFAULT_API, SwoopSocial.apiBase(null, null));
	}

	@Test
	void repliesAndInvitesSayHowTheyWent() {
		SwoopSocial s = new SwoopSocial(new RemoteCosmetics("https://api.example.test", tmp, answering("{}")), null);
		assertNull(s.status());
		s.reply(ROOK, "Rook", "  ");
		s.invite(ROOK, "Rook"); // not on a server
		assertNull(s.status());
		s.reply(ROOK, "Rook", "hi");
		assertEquals(BridgeClient.NO_LAUNCHER, s.status());
		s.reportServer("play.example.net");
		assertEquals("play.example.net", s.server());
		s.reportServer(null);
		assertNull(s.server());
	}
}
