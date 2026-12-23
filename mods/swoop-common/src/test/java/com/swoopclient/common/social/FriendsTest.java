package com.swoopclient.common.social;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.Arrays;

import org.junit.jupiter.api.Test;

class FriendsTest {
	static final String ROOK = "853c80ef3c3749fdaa49938b674adae6";
	static final String ADA = "069a79f444e94726a5befca90e38aaf5";
	static final String BEA = "11111111111111111111111111111111";
	static final String CY = "22222222222222222222222222222222";

	@Test
	void onlineFriendsInGameFirst() {
		Friends f = new Friends();
		f.apply(SocialEvent.welcome(null, Arrays.asList(new Friend(ROOK, "Rook", "online", null), new Friend(ADA, "ada", "in_game", "pvp.example.net"),
				new Friend(BEA, "Bea", "offline", null), new Friend(CY, "Cy", "in_game", null))));
		assertEquals(3, f.online().size());
		assertEquals("ada", f.online().get(0).name());
		assertEquals("Cy", f.online().get(1).name());
		assertEquals("Rook", f.online().get(2).name());
		assertEquals("On pvp.example.net", f.get(ADA).where());
		assertEquals("In a game", f.get(CY).where());
		assertEquals("In the launcher", f.get(ROOK).where());
		assertEquals("Offline", f.get(BEA).where());
	}

	@Test
	void lastMessage() {
		Friends f = new Friends();
		f.apply(SocialEvent.welcome(null, Arrays.asList(new Friend(ROOK, "Rook", "online", null))));
		assertNull(f.lastMessage());
		f.apply(SocialEvent.message("m1", ROOK, null, "you on?\nbig game", 0));
		assertEquals(ROOK, f.lastMessage().from());
		assertEquals("Rook", f.lastMessage().name());
		assertEquals("you on? big game", f.lastMessage().text());
		f.apply(SocialEvent.message("m2", ADA, "Ada", "hi", 0));
		assertEquals("Ada", f.lastMessage().name());
		f.apply(SocialEvent.signedOut());
		assertNull(f.lastMessage());
	}

	@Test
	void inviteLine() {
		assertEquals("Click to join pvp.example.net", FriendToasts.inviteLine("pvp.example.net", true, "K"));
		assertEquals("Press K to join pvp.example.net", FriendToasts.inviteLine("pvp.example.net", false, "K"));
		assertEquals("Open chat and click to join their server", FriendToasts.inviteLine(null, false, null));
	}
}
