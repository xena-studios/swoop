package com.swoopclient.common.hud;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class InfoReaderTest {
	private static final class Fake implements InfoSource {
		boolean world = true;
		boolean hidden;
		double x;
		double z;
		int dimension;
		int held;
		String server;

		@Override public boolean inWorld() { return world; }
		@Override public boolean positionHidden() { return hidden; }
		@Override public double x() { return x; }
		@Override public double z() { return z; }
		@Override public float yaw() { return 270; }
		@Override public float pitch() { return -12.5f; }
		@Override public int dimension() { return dimension; }
		@Override public long dayTime() { return 12 * 24000 + 8500; }
		@Override public int blockLight() { return 7; }
		@Override public String server() { return server; }
		@Override public int online() { return 24; }
		@Override public float saturation() { return 12.75f; }
		@Override public int xpNeededForLevel() { return 62; }
		@Override public float xpProgress() { return 0.5f; }
		@Override public int arrows() { return 64; }
		@Override public int totems() { return 0; }
		@Override public int heldItems() { return held; }
		@Override public int freeSlots() { return 9; }
	}

	private final Fake game = new Fake();
	private Locale saved;

	@BeforeEach
	void plainNumbers() {
		saved = Locale.getDefault(Locale.Category.FORMAT);
		Locale.setDefault(Locale.Category.FORMAT, Locale.ROOT);
	}

	@AfterEach
	void restore() {
		Locale.setDefault(Locale.Category.FORMAT, saved);
	}

	private String read(InfoElement e) {
		return new InfoReader(e).read(game);
	}

	@Test
	void values() {
		assertEquals("12", read(InfoElement.DAY));
		assertEquals("14:30", read(InfoElement.WORLD_TIME));
		assertEquals("7", read(InfoElement.LIGHT));
		assertEquals("24", read(InfoElement.ONLINE));
		assertEquals("12.8", read(InfoElement.SATURATION));
		assertEquals("31 XP", read(InfoElement.XP));
		assertEquals("64", read(InfoElement.ARROWS));
		assertEquals("0", read(InfoElement.TOTEMS), "none left is worth knowing");
		assertEquals("9", read(InfoElement.FREE_SLOTS));
		assertEquals("-90.0 / -12.5", read(InfoElement.ROTATION));
		assertTrue(read(InfoElement.MEMORY).matches("\\d{1,3}%"));
	}

	@Test
	void nothingToShow() {
		assertNull(read(InfoElement.SERVER), "singleplayer");
		assertNull(read(InfoElement.HELD_ITEMS), "empty hand");
		game.hidden = true;
		assertNull(read(InfoElement.ROTATION));
		assertNull(read(InfoElement.NETHER_COORDS));
		assertNull(read(InfoElement.LIGHT));
		game.world = false;
		for (InfoElement e : InfoElement.values()) {
			assertNull(read(e), e.id);
		}
	}

	@Test
	void netherCoordinatesGoBothWays() {
		InfoReader r = new InfoReader(InfoElement.NETHER_COORDS);
		game.x = 128.7;
		game.z = -342.2;
		assertEquals("16, -43", r.read(game));
		assertEquals("Nether", r.label());
		game.dimension = -1;
		assertEquals("1029, -2738", r.read(game));
		assertEquals("Overworld", r.label());
		game.dimension = 1;
		assertNull(r.read(game));
	}

	@Test
	void speedIsAveragedAndTeleportsDontCount() {
		InfoReader r = new InfoReader(InfoElement.SPEED);
		String last = r.read(game);
		assertEquals("0.0 b/s", last);
		for (int i = 0; i < 20; i++) {
			game.x += 0.28;
			last = r.read(game);
		}
		assertEquals("5.6 b/s", last);
		assertSame(last, r.read(at(game.x + 0.28)));
		assertEquals("0.0 b/s", r.read(at(5000)));
	}

	private Fake at(double x) {
		game.x = x;
		return game;
	}

	@Test
	void timesReadNaturally() {
		TextSlot t = new TextSlot();
		assertEquals("0:00", InfoReader.duration(t, 0));
		assertEquals("4:05", InfoReader.duration(t, 245));
		assertEquals("1:24:05", InfoReader.duration(t, 5045));
		assertEquals("0:12.4", InfoReader.tenths(t, 12_430));
		assertEquals("6:00", InfoReader.worldTime(new TextSlot(), 0));
		assertEquals("0:00", InfoReader.worldTime(new TextSlot(), 18000));
		assertEquals("12:00", InfoReader.worldTime(new TextSlot(), -6000), "daylight cycle off");
	}

	@Test
	void stopwatchStartsStopsAndClears() {
		Stopwatch w = new Stopwatch();
		assertEquals(0, w.millis(100));
		w.press(100);
		assertEquals(400, w.millis(500));
		w.press(600);
		assertEquals(500, w.millis(9000));
		w.press(9000);
		assertEquals(0, w.millis(9500));
		w.press(10_000);
		assertEquals(1, w.millis(10_001));
	}

	@Test
	void compassPutsWhatYouFaceInTheMiddle() {
		assertEquals("N", CompassStrip.name(12));
		assertEquals(CompassStrip.WIDTH / 2f, CompassStrip.x(12, 180), 0.01);
		assertEquals(CompassStrip.WIDTH / 2f, CompassStrip.x(12, -540), 0.01);
		assertTrue(CompassStrip.x(18, 180) > CompassStrip.WIDTH / 2f, "east is right of north");
		assertTrue(Float.isNaN(CompassStrip.x(0, 180)), "south is behind you");
		assertNull(CompassStrip.name(1));
	}

	@Test
	void elementsHaveTheirOwnIdsAndPlaces() {
		Set<String> ids = new HashSet<String>();
		Set<String> places = new HashSet<String>();
		for (InfoElement e : InfoElement.values()) {
			assertTrue(ids.add(e.id), e.id);
			assertTrue(places.add(e.x + "," + e.y), e.id);
		}
	}
}
