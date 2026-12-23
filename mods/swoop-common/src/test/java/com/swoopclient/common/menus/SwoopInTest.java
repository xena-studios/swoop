package com.swoopclient.common.menus;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SwoopInTest {
	@Test
	void startsUpAndToTheLeftNoseDown() {
		assertEquals(0, SwoopIn.progress(0), 1e-6);
		assertTrue(SwoopIn.x(0, 48) < -48);
		assertTrue(SwoopIn.y(0, 48) < 0);
		assertTrue(SwoopIn.angle(0) > 0);
	}

	@Test
	void dipsUnderItsPlaceNoseUpBeforeItLands() {
		assertTrue(SwoopIn.y(0.7f, 48) > 0);
		assertTrue(SwoopIn.angle(0.75f) < 0);
	}

	@Test
	void landsLevelInItsPlace() {
		assertEquals(1, SwoopIn.progress(SwoopIn.DURATION), 1e-6);
		assertEquals(1, SwoopIn.progress(SwoopIn.DURATION * 3), 1e-6);
		assertEquals(0, SwoopIn.x(1, 48), 1e-6);
		assertEquals(0, SwoopIn.y(1, 48), 1e-6);
		assertEquals(0, SwoopIn.angle(1), 1e-9);
	}
}
