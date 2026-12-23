package com.swoopclient.common.profiles;

import com.swoopclient.common.SwoopConfig;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.UiTheme;
import com.swoopclient.common.settings.NumberSetting;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.util.Arrays;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;

class ProfilesTest {
	private static Modules modules() {
		Modules m = new Modules();
		Module fps = m.register(new Module("fps", "FPS", true));
		fps.add(new NumberSetting("x", "X", 0.1, 0, 1, 0));
		m.register(new Module("zoom", "Zoom", false));
		return m;
	}

	@Test
	void patterns() {
		assertTrue(ProfileRules.matches("*.hypixel.net", "mc.hypixel.net"));
		assertTrue(ProfileRules.matches("*.hypixel.net", "hypixel.net"));
		assertTrue(ProfileRules.matches("*.hypixel.net", "MC.Hypixel.NET:25565"));
		assertFalse(ProfileRules.matches("*.hypixel.net", "nothypixel.net"));
		assertTrue(ProfileRules.matches("play.example.net:25570", "play.example.net"));
		assertFalse(ProfileRules.matches("play.example.net", "x.play.example.net"));
		assertTrue(ProfileRules.matches("*", "anything.at.all"));
		assertFalse(ProfileRules.matches("", "a"));
		assertEquals("example.net", ProfileRules.normalize(" Example.NET.:25565 "));
	}

	@Test
	void playerRulesBeatServerHintsWhichBeatTheDefault(@TempDir File dir) {
		Modules m = modules();
		SwoopConfig config = new SwoopConfig(new File(dir, "swoop.json"));
		ProfileStore store = new ProfileStore(new File(dir, "profiles.json"));
		Profile pvp = store.create("PvP", m, config);
		Profile bedwars = store.create("Bedwars", m, config);
		Profile chill = store.create("Survival", m, config);
		store.setServers(pvp.id(), Arrays.asList("*.hypixel.net"));
		store.setSingleplayer(chill.id(), true);
		store.setDefault(chill.id());

		assertSame(pvp, ProfileRules.pick(store.all(), "survival", "mc.hypixel.net", "bedwars"), "own rule wins");
		assertSame(bedwars, ProfileRules.pick(store.all(), "survival", "play.other.net", "Bedwars"), "server hint by name");
		assertSame(chill, ProfileRules.pick(store.all(), "survival", "play.other.net", "nope"), "default");
		assertSame(chill, ProfileRules.pick(store.all(), null, null, null), "singleplayer");
		assertNull(ProfileRules.pick(store.all(), null, "play.other.net", null));
	}

	@Test
	void applyAndCaptureRoundTrip(@TempDir File dir) {
		Modules m = modules();
		SwoopConfig config = new SwoopConfig(new File(dir, "swoop.json"));
		ProfileStore store = new ProfileStore(new File(dir, "profiles.json"));
		Profile a = store.create("A", m, config); // fps on, x 0.1, zoom off, swoop theme

		m.get("fps").setUserEnabled(false);
		((NumberSetting) m.get("fps").setting("x")).set(0.8);
		m.get("zoom").setUserEnabled(true);
		config.setTheme(UiTheme.CLASSIC);
		Profile b = store.create("B", m, config);

		store.apply(a, m, config);
		assertTrue(m.get("fps").isUserEnabled());
		assertEquals(0.1, ((NumberSetting) m.get("fps").setting("x")).get(), 1e-9);
		assertFalse(m.get("zoom").isUserEnabled());
		assertEquals(UiTheme.SWOOP, config.theme());
		assertSame(a, store.active());

		// Editing while A is active and capturing updates A, not B.
		m.get("zoom").setUserEnabled(true);
		store.captureActive(m, config);
		store.apply(b, m, config);
		assertEquals(UiTheme.CLASSIC, config.theme());
		store.apply(a, m, config);
		assertTrue(m.get("zoom").isUserEnabled());
	}

	@Test
	void modulesThisGameLacksAreKept(@TempDir File dir) {
		Modules full = modules();
		SwoopConfig config = new SwoopConfig(new File(dir, "swoop.json"));
		ProfileStore store = new ProfileStore(new File(dir, "profiles.json"));
		Profile p = store.create("Full", full, config);

		Modules coreOnly = new Modules();
		coreOnly.register(new Module("zoom", "Zoom", false));
		store.apply(p, coreOnly, config);
		store.captureActive(coreOnly, config);
		assertNotNull(p.modules.get("fps"), "fps isn't here, but stays in the profile");
	}

	@Test
	void saveReloadDuplicateRenameDeleteExportImport(@TempDir File dir) throws Exception {
		Modules m = modules();
		SwoopConfig config = new SwoopConfig(new File(dir, "swoop.json"));
		File file = new File(dir, "shared/profiles.json");
		ProfileStore store = new ProfileStore(file);
		Profile pvp = store.create("PvP", m, config);
		store.setServers(pvp.id(), Arrays.asList("*.hypixel.net", "", "*.HYPIXEL.net"));
		store.setDefault(pvp.id());
		store.apply(pvp, m, config);
		Profile copy = store.duplicate(pvp.id());
		assertEquals("PvP copy", copy.name());
		assertTrue(copy.servers().isEmpty(), "copies don't take the original's servers");
		assertFalse(store.rename(copy.id(), "pvp"), "names are unique");
		assertTrue(store.rename(copy.id(), "Practice"));
		store.save();

		ProfileStore again = new ProfileStore(file);
		again.reload();
		assertEquals(2, again.all().size());
		assertEquals(Collections.singletonList("*.hypixel.net"), again.get(pvp.id()).servers());
		assertEquals(pvp.id(), again.active().id());
		assertEquals(pvp.id(), again.defaultProfile().id());

		String shared = again.export(pvp.id());
		assertFalse(shared.contains("hypixel"), "exports leave servers out");
		Profile imported = again.importJson(shared);
		assertNotNull(imported);
		assertEquals("PvP 2", imported.name());
		assertNull(again.importJson("{not json"));
		assertNull(again.importJson("{\"modules\":{}}"), "a profile needs a name");

		assertTrue(again.delete(pvp.id()));
		assertNull(again.active());
		assertNull(again.defaultProfile());
	}

	@Test
	void brokenFileMeansNoProfiles(@TempDir File dir) throws Exception {
		File file = new File(dir, "profiles.json");
		java.nio.file.Files.write(file.toPath(), "{ broken".getBytes("UTF-8"));
		ProfileStore store = new ProfileStore(file);
		store.reload();
		assertTrue(store.all().isEmpty());
	}

	@Test
	void aServersSuggestionIsNeverSavedAsTheActiveProfile(@TempDir File dir) throws Exception {
		Modules m = modules();
		SwoopConfig config = new SwoopConfig(new File(dir, "swoop.json"));
		File file = new File(dir, "profiles.json");
		ProfileStore store = new ProfileStore(file);
		Profile mine = store.create("Mine", m, config);
		Profile bedwars = store.create("Bedwars", m, config);
		store.apply(mine, m, config);
		store.save();

		store.applyTemporarily(bedwars, m, config);
		assertSame(bedwars, store.active());
		assertTrue(store.temporary());
		store.save();
		ProfileStore other = new ProfileStore(file);
		other.reload();
		assertEquals(mine.id(), other.active().id(), "the file keeps the player's choice");

		store.reload(); // another instance wrote the file: still on the suggestion here
		assertEquals(bedwars.id(), store.active().id());
		assertTrue(store.temporary());

		store.apply(store.get(mine.id()), m, config); // back from the server
		assertFalse(store.temporary());
		store.save();
		other.reload();
		assertEquals(mine.id(), other.active().id());

		// With no profile of the player's own, the suggestion isn't saved either.
		store.apply(null, m, config);
		store.applyTemporarily(store.get(bedwars.id()), m, config);
		store.save();
		other.reload();
		assertNull(other.active());
	}

	@Test
	void savingReplacesTheFile(@TempDir File dir) throws Exception {
		File file = new File(dir, "profiles.json");
		ProfileStore store = new ProfileStore(file);
		store.create("A", modules(), new SwoopConfig(new File(dir, "swoop.json")));
		store.save();
		store.create("B", modules(), new SwoopConfig(new File(dir, "swoop.json")));
		store.save();
		ProfileStore again = new ProfileStore(file);
		again.reload();
		assertEquals(2, again.all().size());
		assertFalse(new File(dir, "profiles.json.tmp").exists());
	}
}
