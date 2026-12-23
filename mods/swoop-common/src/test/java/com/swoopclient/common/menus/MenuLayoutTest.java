package com.swoopclient.common.menus;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MenuLayoutTest {
	private static List<String> ids(List<MenuItem> items) {
		List<String> out = new ArrayList<String>();
		for (MenuItem i : items) {
			out.add(i.id);
		}
		return out;
	}

	@Test
	void defaultsPerScreen() {
		assertEquals(Arrays.asList("singleplayer", "multiplayer", "swoop", "options", "quit"), ids(new MenuLayout(MenuScreen.TITLE).items()));
		assertEquals(MenuBackground.SWOOP, new MenuLayout(MenuScreen.TITLE).background);
		assertEquals(MenuBackground.WORLD, new MenuLayout(MenuScreen.PAUSE).background);
		assertTrue(new MenuLayout(MenuScreen.PAUSE).isDefault());
	}

	@Test
	void reorderHideAndShortcuts() {
		MenuLayout l = new MenuLayout(MenuScreen.TITLE);
		assertTrue(l.move("quit", -1));
		assertFalse(l.move("singleplayer", -1));
		assertEquals("quit", l.items().get(3).id);
		l.get("multiplayer").hidden = true;
		assertEquals(4, l.visible().size());
		MenuItem s = l.addShortcut(MenuItem.Kind.JOIN_SERVER, "play.example.net", "Example");
		assertEquals("shortcut-1", s.id);
		assertEquals("server", s.icon);
		assertFalse(l.remove("options"));
		assertTrue(l.remove(s.id));
		assertFalse(l.isDefault());
	}

	@Test
	void jsonRoundTrip() {
		MenuLayout l = new MenuLayout(MenuScreen.TITLE);
		l.move("quit", -4);
		l.get("swoop").hidden = true;
		l.addShortcut(MenuItem.Kind.OPEN_WORLD, "New World", "My world").placement = new Placement(0.25f, 0.75f);
		l.logo = false;
		l.setLogoStep(5);
		l.logoAt = new Placement(0.1f, 0.1f);
		l.background = MenuBackground.SOLID;
		l.solidColour = 0xFF101820;
		l.setPanelWidth(10);
		MenuLayout back = MenuLayout.fromJson(MenuScreen.TITLE, l.toJson());
		assertEquals(l.toJson(), back.toJson());
		assertEquals("quit", back.items().get(0).id);
		assertTrue(back.get("swoop").hidden);
		assertEquals(MenuLayout.MAX_LOGO, back.logoStep);
		assertEquals(MenuLayout.MIN_PANEL, back.panelWidth);
		assertEquals(0xFF101820, back.solidColour);
		// A new shortcut after reloading never reuses an id.
		assertEquals("shortcut-2", back.addShortcut(MenuItem.Kind.SCREENSHOTS, "", "Shots").id);
	}

	@Test
	void savedLayoutsSurviveNewAndRemovedButtons() {
		JsonObject saved = new JsonParser().parse("{\"items\":[{\"id\":\"quit\"},{\"id\":\"realms\"},{\"id\":\"singleplayer\",\"hidden\":true},"
				+ "{\"id\":\"x\",\"kind\":\"join\",\"arg\":\"a.b\",\"label\":\"A\"},{\"id\":\"y\",\"kind\":\"nonsense\"}]}").getAsJsonObject();
		MenuLayout l = MenuLayout.fromJson(MenuScreen.TITLE, saved);
		List<String> got = ids(l.items());
		assertFalse(got.contains("realms"), "unknown built-ins are dropped");
		assertFalse(got.contains("y"), "broken shortcuts are dropped");
		assertTrue(got.containsAll(Arrays.asList("singleplayer", "multiplayer", "swoop", "options", "quit", "x")));
		assertTrue(l.get("singleplayer").hidden);
		assertEquals(MenuItem.Kind.JOIN_SERVER, l.get("x").kind);
	}

	@Test
	void brokenEntriesFallBackToThePreset() {
		JsonObject bad = new JsonParser().parse("{\"items\":[{\"id\":\"quit\"}],\"logoStep\":\"big\"}").getAsJsonObject();
		assertTrue(MenuLayout.fromJson(MenuScreen.TITLE, bad).isDefault());
		assertTrue(MenuLayout.fromJson(MenuScreen.PAUSE, null).isDefault());
	}

	@Test
	void everyPresetFitsOnScreenWithoutOverlaps() {
		int[][] sizes = {{427, 240}, {480, 270}, {640, 360}, {960, 540}, {320, 240}};
		for (MenuScreen screen : MenuScreen.values()) {
			MenuLayout l = new MenuLayout(screen);
			l.addShortcut(MenuItem.Kind.JOIN_SERVER, "localhost", "Local");
			for (MenuPreset p : MenuPreset.values()) {
				for (int[] s : sizes) {
					MenuGeometry.Result r = MenuGeometry.compute(p, l, s[0], s[1], 22);
					String where = screen + " " + p + " " + s[0] + "x" + s[1];
					assertEquals(l.visible().size(), r.buttons.size(), where);
					for (int i = 0; i < r.buttons.size(); i++) {
						MenuGeometry.Box a = r.buttons.get(i).box;
						assertTrue(a.x >= 0 && a.y >= 0 && a.x + a.w <= s[0] && a.y + a.h <= s[1], where + " in bounds " + a);
						for (int j = i + 1; j < r.buttons.size(); j++) {
							MenuGeometry.Box b = r.buttons.get(j).box;
							boolean overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
							assertFalse(overlap, where + " overlap " + a + " " + b);
						}
					}
					if (r.logo != null) {
						assertTrue(r.logo.box.y >= 0, where + " logo on screen");
					}
				}
			}
		}
	}

	@Test
	void presetsShapeTheMenu() {
		MenuLayout l = new MenuLayout(MenuScreen.TITLE);
		MenuGeometry.Result swoop = MenuGeometry.compute(MenuPreset.CENTRED, l, 640, 360, 22);
		assertNotNull(swoop.panel);
		// Swoop and Options share a row.
		assertEquals(swoop.find("swoop").box.y, swoop.find("options").box.y);
		MenuGeometry.Result dock = MenuGeometry.compute(MenuPreset.DOCK, l, 640, 360, 22);
		assertEquals(MenuGeometry.Style.TILE, dock.buttons.get(0).style);
		assertEquals(dock.buttons.get(0).box.y, dock.buttons.get(4).box.y);
		MenuGeometry.Result side = MenuGeometry.compute(MenuPreset.SIDEBAR, l, 640, 360, 22);
		assertEquals(MenuGeometry.PanelStyle.STRIP, side.panelStyle);
		assertNotNull(side.cards);
		assertNull(MenuGeometry.compute(MenuPreset.SIDEBAR, l, 320, 240, 22).cards, "no cards when there's no room");
		assertNull(MenuGeometry.compute(MenuPreset.COMPACT, l, 640, 360, 22).panel);
		l.logo = false;
		assertNull(MenuGeometry.compute(MenuPreset.CENTRED, l, 640, 360, 22).logo);
	}

	@Test
	void draggedThingsStayWhereTheyWerePut() {
		MenuLayout l = new MenuLayout(MenuScreen.TITLE);
		MenuGeometry.Box before = MenuGeometry.compute(MenuPreset.CENTRED, l, 640, 360, 22).find("quit").box;
		l.get("quit").placement = Placement.of(20, 30, before.w, before.h, 640, 360);
		MenuGeometry.Box after = MenuGeometry.compute(MenuPreset.CENTRED, l, 640, 360, 22).find("quit").box;
		assertEquals(20, after.x);
		assertEquals(30, after.y);
		// At another size it keeps its relative place, and never leaves the screen.
		MenuGeometry.Box small = MenuGeometry.compute(MenuPreset.CENTRED, l, 320, 180, 22).find("quit").box;
		assertTrue(small.x >= 0 && small.x < 30);
		l.get("quit").placement = new Placement(2, -1);
		MenuGeometry.Box clamped = MenuGeometry.compute(MenuPreset.CENTRED, l, 640, 360, 22).find("quit").box;
		assertEquals(640 - clamped.w, clamped.x);
		assertEquals(0, clamped.y);
	}

	@Test
	void snapping() {
		List<Float> lines = Arrays.asList(0f, 320f, 640f);
		float[] s = Snap.snap(310, 40, lines, 4);
		assertEquals(310, s[0], 0.001, "nothing within 4px");
		assertTrue(Float.isNaN(s[1]));
		s = Snap.snap(298, 40, lines, 4);
		assertEquals(300, s[0], 0.001, "centre snaps to 320");
		assertEquals(320, s[1], 0.001);
		s = Snap.snap(602, 40, lines, 4);
		assertEquals(600, s[0], 0.001, "end snaps to 640");
	}

	@Test
	void layoutsAreKeptPerPreset() {
		MenuLayouts all = new MenuLayouts();
		all.get(MenuScreen.TITLE, MenuPreset.SIDEBAR).get("quit").hidden = true;
		assertTrue(all.isCustomised(MenuScreen.TITLE, MenuPreset.SIDEBAR));
		assertFalse(all.isCustomised(MenuScreen.TITLE, MenuPreset.CENTRED));
		assertFalse(all.get(MenuScreen.TITLE, MenuPreset.CENTRED).get("quit").hidden);
		MenuLayouts back = MenuLayouts.fromJson(all.toJson());
		assertTrue(back.get(MenuScreen.TITLE, MenuPreset.SIDEBAR).get("quit").hidden);
		// Untouched presets aren't written at all.
		assertFalse(all.toJson().getAsJsonObject("title").has("centred"));
		back.reset(MenuScreen.TITLE, MenuPreset.SIDEBAR);
		assertFalse(back.get(MenuScreen.TITLE, MenuPreset.SIDEBAR).get("quit").hidden);
		assertEquals(MenuPreset.CENTRED, MenuPreset.parse("nope"));
	}

	@Test
	void otherModsButtonsCanBeMovedAndKept() {
		MenuLayout saved = new MenuLayout(MenuScreen.TITLE);
		MenuItem mods = new MenuItem("btn-fml.menu.mods", MenuItem.Kind.BUILTIN, "", "Mods", false, true, "");
		MenuLayout shown = saved.plus(Arrays.asList(mods));
		shown.move("btn-fml.menu.mods", -1); // above Quit, as Swoop shows it
		saved.adopt(shown);
		assertTrue(saved.move("btn-fml.menu.mods", -1));
		assertEquals(Arrays.asList("singleplayer", "multiplayer", "swoop", "btn-fml.menu.mods", "options", "quit"), ids(saved.items()));
		MenuLayout read = MenuLayout.fromJson(MenuScreen.TITLE, saved.toJson());
		assertEquals(ids(saved.items()), ids(read.items()));
		assertEquals("Mods", read.get("btn-fml.menu.mods").label);
		assertTrue(read.get("btn-fml.menu.mods").isOtherMod());
	}

	@Test
	void buttonsKeepClearOfTheCornerTheyAreAskedTo() {
		MenuLayout l = new MenuLayout(MenuScreen.TITLE);
		for (int h : new int[] {240, 270, 360}) {
			for (MenuPreset p : new MenuPreset[] {MenuPreset.SIDEBAR, MenuPreset.DOCK}) {
				MenuGeometry.Result r = MenuGeometry.compute(p, l, 427, h, 22, 190, 40);
				for (MenuGeometry.ButtonBox b : r.buttons) {
					boolean inCorner = b.box.x < 190 && b.box.y + b.box.h > h - 40;
					assertFalse(inCorner, p + " at 427x" + h + ": " + b.item.id + " covers the corner");
				}
			}
		}
	}
}
