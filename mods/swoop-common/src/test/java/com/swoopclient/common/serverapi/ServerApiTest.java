package com.swoopclient.common.serverapi;

import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ServerApiTest {
	// Real messages, built with Lunar's published apollo-protos classes (Any-packed, as Apollo sends them):
	// server_rule brightness=50, plus mod_setting {freelook.enabled: false, zoom.enabled: false,
	// zoom.scroll-zoom: true, unknownmod.enabled: false}.
	private static final String APOLLO_OVERRIDE = "Clp0eXBlLmdvb2dsZWFwaXMuY29tL2x1bmFyY2xpZW50LmFwb2xsby5jb25maWd1cmFibGUudjEuT3ZlcnJpZGVDb25maWd1cmFibGVTZXR0aW5nc01lc3NhZ2USmQEKKBILc2VydmVyX3J1bGUYASIXCgpicmlnaHRuZXNzEgkRAAAAAAAASUAKbRILbW9kX3NldHRpbmcYASIWChBmcmVlbG9vay5lbmFibGVkEgIgACISCgx6b29tLmVuYWJsZWQSAiAAIhYKEHpvb20uc2Nyb2xsLXpvb20SAiABIhgKEnVua25vd25tb2QuZW5hYmxlZBICIAA=";
	// A bare ConfigurableSettings: mod_setting {zoom.enabled: null} (lift the override).
	private static final String APOLLO_LIFT_ZOOM = "Ckt0eXBlLmdvb2dsZWFwaXMuY29tL2x1bmFyY2xpZW50LmFwb2xsby5jb25maWd1cmFibGUudjEuQ29uZmlndXJhYmxlU2V0dGluZ3MSIRILbW9kX3NldHRpbmciEgoMem9vbS5lbmFibGVkEgIIAA==";
	// DisplayNotificationMessage {title: "Hello", description: "From Apollo", display_time: 3.5s}.
	private static final String APOLLO_NOTIFY = "ClF0eXBlLmdvb2dsZWFwaXMuY29tL2x1bmFyY2xpZW50LmFwb2xsby5ub3RpZmljYXRpb24udjEuRGlzcGxheU5vdGlmaWNhdGlvbk1lc3NhZ2USHgoFSGVsbG8SC0Zyb20gQXBvbGxvIggIAxCAyrXuAQ==";

	private Modules modules;
	private Module zoom;
	private Module freelook;
	private Module fullbright;
	private Module perf;
	private final List<List<String>> policies = new ArrayList<List<String>>();
	private final List<Notification> notes = new ArrayList<Notification>();
	private ServerApi api;

	@BeforeEach
	void setUp() {
		modules = new Modules();
		zoom = modules.register(new Module("zoom", "Zoom", true));
		freelook = modules.register(new Module("freelook", "Freelook", true));
		fullbright = modules.register(new Module("fullbright", "Fullbright", true));
		perf = modules.register(new Module("perf.fastfont", "Fast font", true).notServerBlockable());
		api = new ServerApi(modules, new ServerApi.Listener() {
			@Override
			public void policyChanged(List<Module> disabled) {
				List<String> ids = new ArrayList<String>();
				for (Module m : disabled) {
					ids.add(m.id());
				}
				policies.add(ids);
			}

			@Override
			public void notification(Notification n) {
				notes.add(n);
			}
		});
		api.onJoin("0.1", "1.8.9");
	}

	private static byte[] utf8(String s) {
		return s.getBytes(StandardCharsets.UTF_8);
	}

	@Test
	void helloListsModules() {
		String hello = new String(api.onJoin("0.1", "1.8.9"), StandardCharsets.UTF_8);
		assertEquals("{\"v\":1,\"type\":\"hello\",\"swoop\":\"0.1\",\"minecraft\":\"1.8.9\","
				+ "\"modules\":[\"zoom\",\"freelook\",\"fullbright\",\"perf.fastfont\"]}", hello);
	}

	@Test
	void registerPayloadIsNulSeparated() {
		assertArrayEquals(utf8("swoop:main\0badlion:modapi\0lunar:apollo\0apollo:json"), ServerApi.registerPayload());
	}

	@Test
	void swoopPolicyBlocksModulesAndToastsOnce() {
		assertTrue(api.onPayload("swoop:main", utf8("{\"v\":1,\"type\":\"policy\",\"disabled\":[\"zoom\",\"fullbright\",\"perf.fastfont\",\"nope\"]}")));
		assertTrue(zoom.isBlockedByServer());
		assertTrue(fullbright.isBlockedByServer());
		assertFalse(freelook.isBlockedByServer());
		assertFalse(perf.isBlockedByServer(), "performance modules can't be blocked");
		assertEquals(Arrays.asList(Arrays.asList("zoom", "fullbright")), policies);

		// The same policy again: nothing new to tell the player.
		api.onPayload("swoop:main", utf8("{\"v\":1,\"type\":\"policy\",\"disabled\":[\"fullbright\",\"zoom\"]}"));
		assertEquals(1, policies.size());

		// A new policy replaces the old one.
		api.onPayload("swoop:main", utf8("{\"v\":1,\"type\":\"policy\",\"disabled\":[]}"));
		assertFalse(zoom.isBlockedByServer());
		assertEquals(Arrays.asList(), policies.get(1));
	}

	@Test
	void strictestRuleWinsAcrossSources() {
		api.onPayload("swoop:main", utf8("{\"v\":1,\"type\":\"policy\",\"disabled\":[\"zoom\"]}"));
		api.onPayload("badlion:modapi", utf8("{\"clicksPerSecondLimit\":0,\"modsDisallowed\":{\"Fullbright\":{\"disabled\":true},"
				+ "\"Zoom\":{\"disabled\":false},\"ToggleSneak\":{\"disabled\":false,\"extra_data\":{\"inventorySneak\":{\"disabled\":true}}}}}"));
		assertTrue(zoom.isBlockedByServer(), "Badlion allowing zoom doesn't undo Swoop's block");
		assertTrue(fullbright.isBlockedByServer());
		assertEquals(Arrays.asList(PolicySource.SWOOP), api.blockedBy("zoom"));
		assertEquals(Arrays.asList(PolicySource.BADLION), api.blockedBy("fullbright"));
	}

	@Test
	void disconnectForgetsEverything() {
		api.onPayload("swoop:main", utf8("{\"v\":1,\"type\":\"policy\",\"disabled\":[\"zoom\"]}"));
		api.onPayload("swoop:main", utf8("{\"v\":1,\"type\":\"waypoint.add\",\"id\":\"spawn\",\"name\":\"Spawn\",\"x\":0,\"y\":64,\"z\":0}"));
		api.onDisconnect();
		assertFalse(zoom.isBlockedByServer());
		assertTrue(api.waypoints().all().isEmpty());
		assertTrue(api.blockedBy("zoom").isEmpty());
	}

	@Test
	void notificationsAndWaypoints() {
		api.onPayload("swoop:main", utf8("{\"v\":1,\"type\":\"notify\",\"title\":\"Welcome\",\"text\":\"Have fun\",\"seconds\":99}"));
		assertEquals("Welcome", notes.get(0).title);
		assertEquals(30, notes.get(0).seconds, 0.001, "clamped");

		api.onPayload("swoop:main", utf8("{\"v\":1,\"type\":\"waypoint.add\",\"id\":\"spawn\",\"name\":\"Spawn\",\"x\":1.9,\"y\":64,\"z\":-3,\"color\":\"#336699\"}"));
		ServerWaypoint w = api.waypoints().all().get(0);
		assertEquals(1, w.x);
		assertEquals(-3, w.z);
		assertEquals(0x336699, w.color);
		api.onPayload("swoop:main", utf8("{\"v\":1,\"type\":\"waypoint.remove\",\"id\":\"spawn\"}"));
		assertTrue(api.waypoints().all().isEmpty());
	}

	@Test
	void hostilePayloadsAreIgnoredOnEveryChannel() {
		char[] deep = new char[200000];
		Arrays.fill(deep, '[');
		byte[] nested = new String(deep).getBytes(StandardCharsets.UTF_8);
		byte[] objects = ("{\"v\":1,\"type\":\"policy\",\"x\":" + new String(deep).replace('[', '{')).getBytes(StandardCharsets.UTF_8);
		byte[] huge = new byte[1 << 20];
		Arrays.fill(huge, (byte) ' ');
		for (String channel : ServerApi.channels()) {
			assertTrue(api.onPayload(channel, nested));
			assertTrue(api.onPayload(channel, objects));
			assertTrue(api.onPayload(channel, huge));
			assertTrue(api.onPayload(channel, null));
		}
		assertTrue(api.onPayload("badlion:mods", nested));
		assertTrue(notes.isEmpty());
		assertTrue(policies.isEmpty());
		assertNull(SwoopProtocol.decode(nested));
		assertNull(BadlionCompat.disabled(nested));
	}

	@Test
	void ignoresWhatItDoesntUnderstand() {
		assertNull(SwoopProtocol.decode(utf8("not json")));
		assertNull(SwoopProtocol.decode(utf8("{\"v\":2,\"type\":\"policy\",\"disabled\":[\"zoom\"]}")));
		assertNull(SwoopProtocol.decode(utf8("{\"v\":1,\"type\":\"teleport\"}")));
		assertNull(SwoopProtocol.decode(utf8("{\"v\":1,\"type\":\"waypoint.add\",\"id\":\"x\"}")));
		assertTrue(api.onPayload("swoop:main", utf8("{oops")), "still ours, just ignored");
		assertFalse(api.onPayload("MC|Brand", utf8("vanilla")));
		assertTrue(api.onPayload("lunar:apollo", new byte[] {(byte) 0xFF, (byte) 0xFF}), "garbage doesn't throw");
		assertTrue(policies.isEmpty());
	}

	@Test
	void apolloProtobufModSettings() {
		api.onPayload("lunar:apollo", Base64.getDecoder().decode(APOLLO_OVERRIDE));
		assertTrue(zoom.isBlockedByServer());
		assertTrue(freelook.isBlockedByServer());
		assertFalse(fullbright.isBlockedByServer());
		assertEquals(Arrays.asList(PolicySource.APOLLO), api.blockedBy("freelook"));

		// Overrides accumulate; null lifts one.
		api.onPayload("lunar:apollo", Base64.getDecoder().decode(APOLLO_LIFT_ZOOM));
		assertFalse(zoom.isBlockedByServer());
		assertTrue(freelook.isBlockedByServer());
	}

	@Test
	void apolloProtobufNotification() {
		api.onPayload("lunar:apollo", Base64.getDecoder().decode(APOLLO_NOTIFY));
		assertEquals("Hello", notes.get(0).title);
		assertEquals("From Apollo", notes.get(0).text);
		assertEquals(3.5, notes.get(0).seconds, 0.001);
	}

	@Test
	void apolloJson() {
		api.onPayload("apollo:json", utf8("{\"@type\":\"type.googleapis.com/lunarclient.apollo.configurable.v1.OverrideConfigurableSettingsMessage\","
				+ "\"configurable_settings\":[{\"apollo_module\":\"mod_setting\",\"enable\":true,\"properties\":{\"lighting.enabled\":false}}]}"));
		assertTrue(fullbright.isBlockedByServer());
		api.onPayload("apollo:json", utf8("{\"@type\":\"type.googleapis.com/lunarclient.apollo.configurable.v1.ConfigurableSettings\","
				+ "\"apolloModule\":\"mod_setting\",\"properties\":{\"lighting.enabled\":null}}"));
		assertFalse(fullbright.isBlockedByServer());
		api.onPayload("apollo:json", utf8("{\"@type\":\"type.googleapis.com/lunarclient.apollo.configurable.v1.ConfigurableSettings\","
				+ "\"lunar_client_mod\":\"zoom\",\"enable\":false}"));
		assertTrue(zoom.isBlockedByServer(), "older lunar_client_mod form");
	}

	@Test
	void modNameTables() {
		assertEquals("armor", ModNames.fromBadlion("Armor Status"));
		assertEquals("freelook", ModNames.fromBadlion("perspective"));
		assertEquals("minimap", ModNames.fromBadlion("Minimap"));
		assertEquals("potions", ModNames.fromLunar("potion-effects"));
		assertEquals("reach", ModNames.fromLunar("reach-display"));
		assertEquals("oldanimations", ModNames.fromLunar("one-seven-visuals"));
		assertEquals("compass", ModNames.fromLunar("direction-hud"));
		assertNull(ModNames.fromLunar("hypixelbedwars"));
	}

	@Test
	void policyCarriesAnOptionalProfileHint() {
		java.nio.charset.Charset u = java.nio.charset.Charset.forName("UTF-8");
		SwoopProtocol.Message m = SwoopProtocol.decode("{\"v\":1,\"type\":\"policy\",\"disabled\":[],\"profile\":\" Bedwars \"}".getBytes(u));
		assertEquals("Bedwars", m.profile);
		assertNull(SwoopProtocol.decode("{\"v\":1,\"type\":\"policy\",\"disabled\":[]}".getBytes(u)).profile);

		com.swoopclient.common.Modules modules = new com.swoopclient.common.Modules();
		final String[] got = {"unset"};
		ServerApi api = new ServerApi(modules, new ServerApi.Listener() {
			@Override
			public void policyChanged(java.util.List<com.swoopclient.common.Module> disabled) {
			}

			@Override
			public void notification(Notification n) {
			}
		});
		api.setProfileHintListener(new ServerApi.ProfileHintListener() {
			@Override
			public void profileHint(String profile) {
				got[0] = profile;
			}
		});
		api.onPayload(SwoopProtocol.CHANNEL, "{\"v\":1,\"type\":\"policy\",\"disabled\":[],\"profile\":\"Bedwars\"}".getBytes(u));
		assertEquals("Bedwars", got[0]);
		assertEquals("Bedwars", api.suggestedProfile());
		api.onDisconnect();
		assertNull(api.suggestedProfile());
	}

	@Test
	void oneProfileHintPerConnection() {
		final List<String> hints = new ArrayList<String>();
		api.setProfileHintListener(new ServerApi.ProfileHintListener() {
			@Override
			public void profileHint(String profile) {
				hints.add(profile);
			}
		});
		for (String p : new String[] {"Bedwars", "Skywars", "Bedwars"}) {
			api.onPayload(SwoopProtocol.CHANNEL, utf8("{\"v\":1,\"type\":\"policy\",\"disabled\":[],\"profile\":\"" + p + "\"}"));
		}
		api.onPayload(SwoopProtocol.CHANNEL, utf8("{\"v\":1,\"type\":\"policy\",\"disabled\":[]}"));
		assertEquals(Arrays.asList("Bedwars"), hints);
		assertEquals("Bedwars", api.suggestedProfile());

		api.onDisconnect();
		api.onJoin("0.1", "1.8.9");
		api.onPayload(SwoopProtocol.CHANNEL, utf8("{\"v\":1,\"type\":\"policy\",\"disabled\":[],\"profile\":\"Skywars\"}"));
		assertEquals(Arrays.asList("Bedwars", "Skywars"), hints, "a new connection gets a new hint");
	}

	@Test
	void notificationsAreRateLimited() {
		final long[] now = {1000};
		api.clock = new java.util.function.LongSupplier() {
			@Override
			public long getAsLong() {
				return now[0];
			}
		};
		byte[] note = utf8("{\"v\":1,\"type\":\"notify\",\"title\":\"Hi\"}");
		for (int i = 0; i < 50; i++) {
			api.onPayload(SwoopProtocol.CHANNEL, note);
		}
		assertEquals(ServerApi.NOTIFY_BURST, notes.size());
		now[0] += ServerApi.NOTIFY_WINDOW_MS;
		api.onPayload(SwoopProtocol.CHANNEL, note);
		assertEquals(ServerApi.NOTIFY_BURST + 1, notes.size(), "allowed again once the window passes");
	}

	@Test
	void notificationTextIsCapped() {
		StringBuilder longText = new StringBuilder();
		for (int i = 0; i < 5000; i++) {
			longText.append("word ");
		}
		api.onPayload(SwoopProtocol.CHANNEL, utf8("{\"v\":1,\"type\":\"notify\",\"title\":\"" + longText + "\",\"text\":\"" + longText + "\"}"));
		assertEquals(Notification.MAX_TITLE, notes.get(0).title.length());
		assertEquals(Notification.MAX_TEXT, notes.get(0).text.length());
		// Never cut between the halves of a surrogate pair.
		String emoji = "\uD83D\uDE00";
		StringBuilder pairs = new StringBuilder("x");
		for (int i = 0; i < 100; i++) {
			pairs.append(emoji);
		}
		String title = new Notification(pairs.toString(), "", 5).title;
		assertEquals(Notification.MAX_TITLE - 1, title.length());
		assertFalse(Character.isHighSurrogate(title.charAt(title.length() - 1)));
	}

	@Test
	void waypointsAreCapped() {
		for (int i = 0; i < ServerWaypoints.MAX + 50; i++) {
			api.onPayload(SwoopProtocol.CHANNEL, utf8("{\"v\":1,\"type\":\"waypoint.add\",\"id\":\"w" + i + "\",\"x\":0,\"y\":0,\"z\":0}"));
		}
		assertEquals(ServerWaypoints.MAX, api.waypoints().all().size());
		// Moving one that's already there still works at the limit.
		api.onPayload(SwoopProtocol.CHANNEL, utf8("{\"v\":1,\"type\":\"waypoint.add\",\"id\":\"w0\",\"x\":5,\"y\":0,\"z\":0}"));
		assertEquals(5, api.waypoints().all().get(0).x);

		StringBuilder longId = new StringBuilder();
		for (int i = 0; i <= SwoopProtocol.MAX_WAYPOINT_ID; i++) {
			longId.append('a');
		}
		assertNull(SwoopProtocol.decode(utf8("{\"v\":1,\"type\":\"waypoint.add\",\"id\":\"" + longId + "\",\"x\":0,\"y\":0,\"z\":0}")));
		assertNull(SwoopProtocol.decode(utf8("{\"v\":1,\"type\":\"waypoint.remove\",\"id\":\"" + longId + "\"}")));
		assertNull(SwoopProtocol.decode(utf8("{\"v\":1,\"type\":\"waypoint.add\",\"id\":\"a\",\"world\":\"" + longId + longId + "\",\"x\":0,\"y\":0,\"z\":0}")));
		SwoopProtocol.Message m = SwoopProtocol.decode(utf8("{\"v\":1,\"type\":\"waypoint.add\",\"id\":\"a\",\"name\":\"" + longId + longId + "\",\"x\":0,\"y\":0,\"z\":0}"));
		assertEquals(SwoopProtocol.MAX_WAYPOINT_NAME, m.waypoint.name.length());
	}

	@Test
	void apolloModsSwoopDoesntHaveArentKept() throws Exception {
		ApolloCompat apollo = new ApolloCompat();
		for (int i = 0; i < 100; i++) {
			apollo.read("apollo:json", utf8("{\"@type\":\"type.googleapis.com/lunarclient.apollo.configurable.v1.ConfigurableSettings\","
					+ "\"apollo_module\":\"mod_setting\",\"properties\":{\"made-up-" + i + ".enabled\":false,\"zoom.enabled\":false}}"));
		}
		assertEquals(java.util.Collections.singleton("zoom"), apollo.disabledSwoopModules());
		java.lang.reflect.Field kept = ApolloCompat.class.getDeclaredField("disabled");
		kept.setAccessible(true);
		assertEquals(1, ((java.util.Set<?>) kept.get(apollo)).size());
	}
}
