package com.swoopclient.common.profiles;

import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.SwoopConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ProfileSwitcherTest {
	@TempDir
	File dir;
	private final Modules modules = new Modules();
	private final List<String> notices = new ArrayList<String>();
	private ProfileSwitcher switcher;
	private String pvp;

	@BeforeEach
	void setUp() {
		modules.register(new Module("zoom", "Zoom", false));
		final SwoopConfig config = new SwoopConfig(new File(dir, "swoop.json"));
		switcher = new ProfileSwitcher(modules, new ProfileSwitcher.Game() {
			@Override
			public File file() {
				return new File(dir, "profiles.json");
			}

			@Override
			public SwoopConfig config() {
				return config;
			}

			@Override
			public void writeConfig() {
			}

			@Override
			public void notice(String title, String text, long millis) {
				notices.add(title + "|" + text);
			}

			@Override
			public void saveFailed(IOException e) {
				throw new AssertionError(e);
			}
		});
		ProfileStore store = switcher.store();
		pvp = store.create("PvP", modules, config).id();
		store.create("Building", modules, config);
		store.apply(null, modules, config);
		switcher.save();
	}

	private String active() {
		Profile p = switcher.cached().active();
		return p == null ? "none" : p.name();
	}

	@Test
	void aServersSuggestionLastsForTheVisit() {
		switcher.onHint("Building"); // not on a server yet
		assertEquals("none", active());
		switcher.onJoin("play.example.net");
		switcher.onHint("Building");
		assertEquals("Building", active());
		switcher.onLeave();
		assertEquals("none", active());
		assertEquals("Profile: Building|Suggested by this server", notices.get(0));
	}

	@Test
	void thePlayersOwnRuleBeatsTheSuggestion() {
		switcher.store().setServers(pvp, Collections.singletonList("*.example.net"));
		switcher.save();
		switcher.onJoin("play.example.net");
		switcher.onHint("Building");
		assertEquals("PvP", active());
		assertEquals(Collections.singletonList("Profile: PvP|For play.example.net"), notices);
		switcher.onLeave();
		assertEquals("none", active());
	}
}
