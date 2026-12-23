package com.swoopclient.common.social;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import org.junit.jupiter.api.Test;

class BadgeIconTest {
	@Test
	void isTheBirdOnAClearBackground() {
		int[] px = BadgeIcon.argb();
		assertEquals(64, px.length);
		assertEquals(0, px[0]);
		assertEquals(0, px[63]);
		assertNotEquals(0, px[7] >>> 24, "wing tip");
		assertNotEquals(0, px[4 * 8 + 7] >>> 24, "beak");
		assertNotEquals(0, px[7 * 8] >>> 24, "tail");
		assertEquals(9, BadgeIcon.nameOffset());
	}
}
