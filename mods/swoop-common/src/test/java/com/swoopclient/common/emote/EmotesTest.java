package com.swoopclient.common.emote;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

class EmotesTest {
	private static final UUID A = new UUID(0, 1);
	private static final UUID B = new UUID(0, 2);

	private static float[] angles() {
		return new float[Emote.ANGLES];
	}

	@Test
	void idsFitWhatTheServiceTakes() {
		Set<String> ids = new HashSet<String>();
		for (Emote e : Emote.values()) {
			assertTrue(e.id().matches("[a-z0-9-]{1,32}"), e.id());
			assertTrue(ids.add(e.id()));
			assertSame(e, Emote.byId(e.id()));
		}
		assertNull(Emote.byId("moonwalk"));
		assertNull(Emote.byId(null));
	}

	@Test
	void startsAndEndsAtTheGamesOwnPose() {
		Emotes emotes = new Emotes();
		for (Emote e : Emote.values()) {
			emotes.start(A, e, 1000);
			float[] a = angles();
			a[Emote.RIGHT_ARM_X] = 0.4f;
			float[] before = a.clone();
			assertTrue(emotes.pose(A, 1000, a));
			assertArrayEquals(before, a, 1e-4f, e.id());
			assertTrue(emotes.pose(A, 1000 + e.millis() / 2, a));
			assertFalse(Arrays.equals(before, a), e.id());
			a = before.clone();
			emotes.pose(A, 1000 + e.millis() - 1, a);
			assertArrayEquals(before, a, 0.01f, e.id());
			assertFalse(emotes.pose(A, 1000 + e.millis(), a));
		}
	}

	@Test
	void onlyThePlayerPlayingIsPosed() {
		Emotes emotes = new Emotes();
		emotes.start(A, Emote.WAVE, 0);
		float[] a = angles();
		assertFalse(emotes.pose(B, 500, a));
		assertArrayEquals(angles(), a);
		assertTrue(emotes.isPlaying(A));
		assertFalse(emotes.isPlaying(B));
	}

	@Test
	void movingEndsIt() {
		Emotes emotes = new Emotes();
		emotes.start(A, Emote.DANCE, 0);
		emotes.at(A, 10, 64, 10, 50);
		emotes.at(A, 10.05, 64, 10, 100);
		emotes.tick(1000);
		assertTrue(emotes.isPlaying(A));
		emotes.at(A, 10.5, 64, 10, 1000);
		assertTrue(emotes.pose(A, 1001, angles())); // eases out
		emotes.tick(1000 + Emotes.BLEND_MS);
		assertTrue(emotes.isEmpty());
	}

	@Test
	void yoursHaveAShortWait() {
		Emotes emotes = new Emotes();
		assertTrue(emotes.startOwn(A, Emote.WAVE, 1000));
		assertFalse(emotes.startOwn(A, Emote.CLAP, 1200));
		assertTrue(emotes.startOwn(A, Emote.CLAP, 1000 + Emotes.OWN_EVERY_MS));
	}

	@Test
	void theWheelPointsAtItsPlaces() {
		for (int i = 0; i < Emote.values().length; i++) {
			assertEquals(i, EmoteWheel.at(EmoteWheel.x(i, 60), EmoteWheel.y(i, 60), 20));
		}
		assertEquals(-1, EmoteWheel.at(3, 3, 20));
		assertEquals(0, EmoteWheel.at(-1, -60, 20)); // just left of the top is still the top
	}
}
