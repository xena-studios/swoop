package com.swoopclient.common.waypoints;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class WaypointsTest {
	@Test
	void scopesNormalizeAddressesAndKeepDimensions() {
		assertEquals("server:play.example.net/0", Scope.server("Play.Example.NET:25565", 0));
		assertEquals("server:play.example.net/0", Scope.server(" play.example.net. ", 0));
		assertEquals("server:localhost:25577/-1", Scope.server("localhost:25577", -1));
		assertEquals("world:New World/1", Scope.world("New World", 1));
		assertEquals(-1, Scope.dimension("server:localhost:25577/-1"));
		assertEquals("Nether", Scope.dimensionName(-1));
	}

	@Test
	void serverWorldNamesMapToDimensions() {
		assertEquals(Integer.valueOf(-1), Scope.dimensionOf("world_nether"));
		assertEquals(Integer.valueOf(-1), Scope.dimensionOf("minecraft:the_nether"));
		assertEquals(Integer.valueOf(1), Scope.dimensionOf("world_the_end"));
		assertEquals(Integer.valueOf(0), Scope.dimensionOf("world"));
		assertEquals(Integer.valueOf(0), Scope.dimensionOf("minecraft:overworld"));
		assertNull(Scope.dimensionOf(""));
		assertNull(Scope.dimensionOf("skyblock_islands"), "unknown: show everywhere");
	}

	@Test
	void saveAndLoadRoundTrip(@TempDir Path dir) throws Exception {
		File f = dir.resolve("config/swoop-waypoints.json").toFile();
		WaypointStore store = new WaypointStore(f);
		String s = Scope.server("play.example.net", 0);
		Waypoint base = WaypointStore.create("Base", 10, 64, -3, 0x5CB8FF);
		base.setVisible(false);
		store.put(s, base);
		store.setDeath(s, 1, 2, 3);
		store.putServer("spawn", "Spawn", 0, 70, 0, 0xFFFFFF, null); // never saved
		store.save();

		WaypointStore again = new WaypointStore(f);
		again.load();
		List<Waypoint> list = again.list(s);
		assertEquals(2, list.size(), "server waypoints aren't saved");
		Waypoint b = again.get(s, base.id());
		assertEquals("Base", b.name());
		assertEquals(0x5CB8FF, b.color());
		assertFalse(b.visible());
		assertEquals(Waypoint.Kind.DEATH, list.get(1).kind());
		assertTrue(again.list(Scope.server("play.example.net", -1)).isEmpty(), "other dimension is separate");
	}

	@Test
	void oneDeathWaypointPerScope() {
		WaypointStore store = new WaypointStore(new File("unused.json"));
		String s = Scope.world("w", 0);
		store.setDeath(s, 1, 1, 1);
		Waypoint second = store.setDeath(s, 9, 9, 9);
		assertEquals(1, store.list(s).size());
		assertEquals(9, store.list(s).get(0).x());
		assertSame(second, store.list(s).get(0));
	}

	@Test
	void serverWaypointsFollowDimensionAndClearOnDisconnect() {
		WaypointStore store = new WaypointStore(new File("unused.json"));
		store.putServer("a", "Everywhere", 0, 64, 0, 0xFFFFFF, null);
		store.putServer("b", "Nether only", 0, 64, 0, 0xFFFFFF, -1);
		assertEquals(1, store.list(Scope.server("x", 0)).size());
		assertEquals(2, store.list(Scope.server("x", -1)).size());
		store.putServer("a", "Renamed", 1, 1, 1, 0, null);
		assertEquals("Renamed", store.list(Scope.server("x", 0)).get(0).name(), "same id replaces");
		assertTrue(store.removeServer("b"));
		store.clearServer();
		assertTrue(store.list(Scope.server("x", -1)).isEmpty());
	}

	@Test
	void serverWaypointsCantBeSavedOrRemovedAsPlayerOnes() {
		WaypointStore store = new WaypointStore(new File("unused.json"));
		Waypoint w = store.putServer("a", "S", 0, 0, 0, 0, null);
		assertThrows(IllegalArgumentException.class, () -> store.put("s", w));
		assertFalse(store.remove(Scope.server("x", 0), "a"));
	}

	@Test
	void brokenFileLoadsEmpty(@TempDir Path dir) throws Exception {
		File f = dir.resolve("w.json").toFile();
		FileOutputStream out = new FileOutputStream(f);
		out.write("{ not json".getBytes("UTF-8"));
		out.close();
		WaypointStore store = new WaypointStore(f);
		store.load();
		assertTrue(store.list("anything/0").isEmpty());
	}

	@Test
	void namesAndColoursAreSanitised() {
		Waypoint w = WaypointStore.create("   ", 0, 0, 0, 0xFFF5A524);
		assertEquals("Waypoint", w.name());
		assertEquals(0xF5A524, w.color(), "alpha dropped");
		w.setName(new String(new char[100]).replace((char) 0, (char) 120));
		assertEquals(Waypoint.MAX_NAME, w.name().length());
		assertEquals(WaypointColors.PALETTE[1], WaypointColors.next(WaypointColors.PALETTE[0]));
		assertEquals(WaypointColors.PALETTE[0], WaypointColors.next(0x123456));
	}

	@Test
	void fadeAndLabels() {
		assertEquals(0f, WaypointFade.beamAlpha(2), 1e-6, "invisible up close");
		assertTrue(WaypointFade.beamAlpha(50) > WaypointFade.beamAlpha(2000));
		assertTrue(WaypointFade.labelScale(600) > WaypointFade.labelScale(10));
		assertEquals(1.0, WaypointFade.clampFactor(50, 100), 0);
		assertEquals(0.5, WaypointFade.clampFactor(200, 100), 1e-9);
		assertEquals("12m", WaypointFade.distanceLabel(12.4));
		assertEquals("1.4km", WaypointFade.distanceLabel(1449));
		assertEquals("2km", WaypointFade.distanceLabel(2010));
	}
}
