package com.swoopclient.common;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.FileOutputStream;

import static org.junit.jupiter.api.Assertions.*;

class UiThemeTest {
	@Test
	void parseFallsBackToSwoop() {
		assertEquals(UiTheme.CLASSIC, UiTheme.parse("classic"));
		assertEquals(UiTheme.CLASSIC, UiTheme.parse(" Classic "));
		assertEquals(UiTheme.SWOOP, UiTheme.parse("swoop"));
		assertEquals(UiTheme.SWOOP, UiTheme.parse("something-else"));
		assertEquals(UiTheme.SWOOP, UiTheme.parse(null));
	}

	@Test
	void threeStylesOldConfigsKeepTheirChoice() {
		// Configs from before Pixel: "swoop" stays Swoop (now the launcher-like style), "classic" is Minecraft.
		assertEquals(UiTheme.PIXEL, UiTheme.parse("pixel"));
		assertEquals("Minecraft", UiTheme.CLASSIC.label());
		assertTrue(UiTheme.SWOOP.ownScreens());
		assertTrue(UiTheme.PIXEL.ownScreens());
		assertFalse(UiTheme.CLASSIC.ownScreens());
		assertEquals(UiTheme.PIXEL, UiTheme.SWOOP.next());
		assertEquals(UiTheme.SWOOP, UiTheme.CLASSIC.next());
	}

	@Test
	void themeRoundTripsWithModules(@TempDir File dir) throws Exception {
		File file = new File(dir, "swoop.json");
		Modules modules = new Modules();
		Module fps = modules.register(new Module("fps", "FPS", true));
		fps.setUserEnabled(false);

		SwoopConfig config = new SwoopConfig(file);
		config.setTheme(UiTheme.CLASSIC);
		config.setClassicOffered(true);
		config.setPackDefaultApplied(true);
		config.setPackEnabledBySwoop(true);
		config.save(modules);

		Modules fresh = new Modules();
		Module fps2 = fresh.register(new Module("fps", "FPS", true));
		SwoopConfig loaded = new SwoopConfig(file);
		loaded.load(fresh);
		assertEquals(UiTheme.CLASSIC, loaded.theme());
		assertTrue(loaded.classicOffered());
		assertTrue(loaded.packDefaultApplied());
		assertTrue(loaded.packEnabledBySwoop());
		assertFalse(fps2.isUserEnabled());
	}

	@Test
	void oldConfigWithoutUiKeepsDefaults(@TempDir File dir) throws Exception {
		File file = new File(dir, "swoop.json");
		FileOutputStream out = new FileOutputStream(file);
		out.write("{\"modules\":{\"fps\":{\"enabled\":true}}}".getBytes("UTF-8"));
		out.close();
		SwoopConfig config = new SwoopConfig(file);
		config.load(new Modules());
		assertEquals(UiTheme.SWOOP, config.theme());
		assertFalse(config.classicOffered());
		assertFalse(config.packDefaultApplied(), "an old config still gets the first-run pack default");
		assertFalse(config.packEnabledBySwoop());
	}
}
