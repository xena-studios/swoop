package com.swoopclient.common.social;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Arrays;
import java.util.Collections;

import org.junit.jupiter.api.Test;

class FriendToastsTest {
	static final String ROOK = "853c80ef3c3749fdaa49938b674adae6";
	static final String ADA = "069a79f444e94726a5befca90e38aaf5";

	static SocialEvent presence(String uuid, String name, String state, String server) {
		return SocialEvent.presence(new Friend(uuid, name, state, server));
	}

	@Test
	void nothingFromTheSnapshot() {
		FriendToasts t = new FriendToasts();
		t.accept(SocialEvent.welcome(null, Arrays.asList(new Friend(ROOK, "Rook", "online", null))), 0);
		assertNull(t.poll());
		// Already online in the snapshot: no "is online" when presence repeats it.
		assertNull(t.accept(presence(ROOK, "Rook", "online", null), 10));
	}

	@Test
	void onlineAndJoined() {
		FriendToasts t = new FriendToasts();
		t.accept(SocialEvent.welcome(null, Arrays.asList(new Friend(ROOK, "Rook", "offline", null),
				new Friend(ADA, "Ada", "online", null))), 0);
		Toast on = t.accept(presence(ROOK, "Rook", "online", null), 0);
		assertEquals(Toast.Kind.ONLINE, on.kind());
		assertEquals("Rook is online", on.title());
		assertEquals(ROOK, on.friendUuid());
		assertEquals(5000, on.durationMs());
		Toast joined = t.accept(presence(ADA, "Ada", "in_game", "pvp.example.net"), 0);
		assertEquals(Toast.Kind.JOINED, joined.kind());
		assertEquals("Ada joined pvp.example.net", joined.title());
		// In game without a server (not shared): nothing.
		assertNull(t.accept(presence(ROOK, "Rook", "in_game", null), 70000));
		// Going offline: nothing.
		assertNull(t.accept(presence(ROOK, "Rook", "offline", null), 140000));
		// Coming online straight onto a server is a "joined".
		assertEquals(Toast.Kind.JOINED, t.accept(presence(ROOK, null, "in_game", "mc.example.org"), 210000).kind());
	}

	@Test
	void onePresenceToastPerFriendAMinute() {
		FriendToasts t = new FriendToasts();
		assertEquals(Toast.Kind.ONLINE, t.accept(presence(ROOK, "Rook", "online", null), 0).kind());
		assertNull(t.accept(presence(ROOK, "Rook", "in_game", "a.example"), 1000));
		assertNull(t.accept(presence(ROOK, "Rook", "offline", null), 2000));
		assertNull(t.accept(presence(ROOK, "Rook", "online", null), 3000));
		assertEquals(Toast.Kind.JOINED, t.accept(presence(ROOK, "Rook", "in_game", "b.example"), 61000).kind());
		// Another friend isn't held back.
		assertEquals(Toast.Kind.ONLINE, t.accept(presence(ADA, "Ada", "online", null), 61500).kind());
	}

	@Test
	void messagesAndInvites() {
		FriendToasts t = new FriendToasts();
		Toast m = t.accept(SocialEvent.message("m1", ROOK, "Rook", "you on?", 5), 0);
		assertEquals(Toast.Kind.MESSAGE, m.kind());
		assertEquals("Rook", m.title());
		assertEquals("you on?", m.body());
		char[] longText = new char[300];
		Arrays.fill(longText, 'a');
		Toast big = t.accept(SocialEvent.message("m2", ROOK, null, new String(longText), 5), 0);
		assertEquals("A friend", big.title());
		assertEquals(FriendToasts.MAX_MESSAGE, big.body().length());
		assertTrue(big.body().endsWith("..."));
		Toast inv = t.accept(SocialEvent.invite("inv_1", ROOK, "Rook", "pvp.example.net", 6), 0);
		assertEquals(Toast.Kind.INVITE, inv.kind());
		assertEquals("Rook invited you", inv.title());
		assertEquals("pvp.example.net", inv.body());
		assertEquals("inv_1", inv.inviteId());
		assertEquals(30000, inv.durationMs());
		assertEquals(m, t.poll());
	}

	@Test
	void atMostFiveWaitingPresenceDroppedFirst() {
		FriendToasts t = new FriendToasts();
		t.accept(presence(ROOK, "Rook", "online", null), 0);
		for (int i = 0; i < 5; i++) {
			t.accept(SocialEvent.message("m" + i, ADA, "Ada", "hi " + i, 0), 0);
		}
		assertEquals(5, t.size());
		Toast first = t.poll();
		assertEquals(Toast.Kind.MESSAGE, first.kind());
		assertEquals("hi 0", first.body());
		// With only messages waiting, the oldest goes.
		t.accept(SocialEvent.message("m5", ADA, "Ada", "hi 5", 0), 0);
		t.accept(SocialEvent.message("m6", ADA, "Ada", "hi 6", 0), 0);
		assertEquals(5, t.size());
		assertEquals("hi 2", t.poll().body());
	}

	@Test
	void signingOutClearsEverything() {
		FriendToasts t = new FriendToasts();
		t.accept(SocialEvent.invite("inv_1", ROOK, "Rook", "x", 0), 0);
		t.accept(SocialEvent.signedOut(), 0);
		assertNull(t.poll());
		t.accept(SocialEvent.friends(Collections.<Friend>emptyList()), 0);
		assertNull(t.poll());
	}
}
