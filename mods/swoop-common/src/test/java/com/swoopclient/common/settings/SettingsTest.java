package com.swoopclient.common.settings;

import com.swoopclient.common.SwoopConfig;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.ServerPolicy;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.nio.file.Files;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;

class SettingsTest {
	@Test
	void numberClampsAndSnaps() {
		NumberSetting n = new NumberSetting("scale", "Scale", 1, 0.5, 2, 0.1);
		n.set(5.0);
		assertEquals(2, n.get(), 1e-9);
		n.set(0.73);
		assertEquals(0.7, n.get(), 1e-9);
		n.setFraction(0.5);
		assertEquals(1.3, n.get(), 1e-9);
		n.set(Double.NaN);
		assertEquals(1.3, n.get(), 1e-9);
		assertEquals("1.3", n.display());
		assertEquals("75%", new NumberSetting("o", "O", 75, 0, 100, 5).suffix("%").display());
	}

	@Test
	void colorParsesAndForcesOpaque() {
		assertEquals(Integer.valueOf(0xFFF5A524), ColorSetting.parse("#f5a524"));
		assertEquals(Integer.valueOf(0x80000000), ColorSetting.parse("#80000000"));
		assertNull(ColorSetting.parse("nope"));
		ColorSetting opaque = new ColorSetting("c", "C", 0xFFFFFFFF, false);
		opaque.set(0x00123456);
		assertEquals(0xFF123456, opaque.argb());
		assertEquals("#FF123456", ColorSetting.hex(opaque.argb()));
	}

	@Test
	void enumCyclesBothWays() {
		EnumSetting e = new EnumSetting("fmt", "Format", "24h", "12h", "24h");
		e.cycle(1);
		assertEquals("12h", e.get());
		e.cycle(-1);
		assertEquals("24h", e.get());
		e.set("bogus");
		assertEquals("24h", e.get());
		assertThrows(IllegalArgumentException.class, () -> new EnumSetting("x", "X", "c", "a", "b"));
	}

	@Test
	void serverOnlyBlocksBlockableModules() {
		Modules modules = new Modules();
		Module zoom = modules.register(new Module("zoom", "Zoom", Category.PVP, true));
		Module perf = modules.register(new Module("perf.x", "Perf", Category.PERFORMANCE, true).notServerBlockable());
		modules.applyPolicy(new ServerPolicy(java.util.Arrays.asList("zoom", "perf.x")));
		assertFalse(zoom.isActive());
		assertTrue(perf.isActive());
		assertEquals(Collections.singletonList(perf), modules.in(Category.PERFORMANCE));
	}

	@Test
	void settingsRoundTripIncludingLateRegistration(@TempDir File dir) throws Exception {
		File file = new File(dir, "swoop.json");
		Modules a = new Modules();
		Module clock = a.register(new Module("clock", "Clock", Category.HUD, false));
		EnumSetting fmt = clock.add(new EnumSetting("format", "Format", "24h", "12h", "24h"));
		ColorSetting color = clock.add(new ColorSetting("color", "Colour", 0xFFFFFFFF, false));
		KeySetting key = clock.add(new KeySetting("key", "Key", KeySetting.NONE));
		BoolSetting shadow = clock.add(new BoolSetting("shadow", "Shadow", true).<BoolSetting>describe("Text shadow"));
		clock.setUserEnabled(true);
		fmt.set("12h");
		color.set(0xFFF5A524);
		key.set(42);
		shadow.toggle();
		new SwoopConfig(file).save(a);

		// Load before the module exists; it registers later and adds settings after registering.
		Modules b = new Modules();
		SwoopConfig config = new SwoopConfig(file);
		config.load(b);
		Module clock2 = b.register(new Module("clock", "Clock", Category.HUD, false));
		EnumSetting fmt2 = clock2.add(new EnumSetting("format", "Format", "24h", "12h", "24h"));
		ColorSetting color2 = clock2.add(new ColorSetting("color", "Colour", 0xFFFFFFFF, false));
		KeySetting key2 = clock2.add(new KeySetting("key", "Key", KeySetting.NONE));
		BoolSetting shadow2 = clock2.add(new BoolSetting("shadow", "Shadow", true));
		assertTrue(clock2.isUserEnabled());
		assertEquals("12h", fmt2.get());
		assertEquals(0xFFF5A524, color2.argb());
		assertEquals(42, key2.keyCode());
		assertFalse(shadow2.isOn());
	}

	@Test
	void unknownModulesSurviveSaveAndBadValuesKeepDefaults(@TempDir File dir) throws Exception {
		File file = new File(dir, "swoop.json");
		Files.write(file.toPath(), ("{\"modules\":{\"future\":{\"enabled\":true,\"settings\":{\"x\":1}},"
				+ "\"fps\":{\"enabled\":false,\"settings\":{\"scale\":\"big\",\"color\":\"#zz\"}}}}").getBytes("UTF-8"));
		Modules m = new Modules();
		Module fps = m.register(new Module("fps", "FPS", Category.HUD, true));
		NumberSetting scale = fps.add(new NumberSetting("scale", "Scale", 1, 0.5, 2, 0.1));
		ColorSetting color = fps.add(new ColorSetting("color", "Colour", 0xFFFFFFFF, false));
		SwoopConfig config = new SwoopConfig(file);
		config.load(m);
		assertFalse(fps.isUserEnabled());
		assertEquals(1, scale.get(), 1e-9);
		assertEquals(0xFFFFFFFF, color.argb());
		config.save(m);
		String saved = new String(Files.readAllBytes(file.toPath()), "UTF-8");
		assertTrue(saved.contains("\"future\""), saved);
	}

	@Test
	void oldSavedValuesMigrate(@TempDir File dir) throws Exception {
		// A HUD style saved before there were four kinds and a "Show label" switch.
		File file = new File(dir, "swoop.json");
		Files.write(file.toPath(), ("{\"modules\":{\"hud\":{\"enabled\":true,\"settings\":"
				+ "{\"style.kind\":\"pill\",\"style.label\":\"hidden\",\"style.chroma\":true}}}}").getBytes("UTF-8"));
		Modules m = new Modules();
		Module hud = m.register(new Module("hud", "HUD", Category.HUD, true));
		EnumSetting kind = hud.add(new EnumSetting("style.kind", "Style", "panel", "panel", "box", "text", "badge").alias("pill", "panel"));
		BoolSetting showLabel = hud.add(new BoolSetting("style.showLabel", "Show label", true)
				.<BoolSetting>migrateFrom(saved -> new com.google.gson.JsonPrimitive(!"hidden".equals(saved.get("style.label").getAsString()))));
		EnumSetting color = hud.add(new EnumSetting("style.color", "Colour", "theme", "theme", "chroma", "custom")
				.<EnumSetting>migrateFrom(saved -> saved.has("style.chroma") ? new com.google.gson.JsonPrimitive("chroma") : null));
		new SwoopConfig(file).load(m);
		assertEquals("panel", kind.get());
		assertFalse(showLabel.isOn());
		assertEquals("chroma", color.get());
	}
}
