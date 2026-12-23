package com.swoopclient.common;

import org.junit.jupiter.api.Test;

import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class PackDefaultsTest {
	private static final String PACK = "Swoop.zip";

	private static SwoopConfig config() {
		return new SwoopConfig(new File("unused.json"));
	}

	@Test
	void firstRunAddsThePackBelowThePlayersPacks() {
		SwoopConfig c = config();
		List<String> packs = new ArrayList<>(Arrays.asList("Faithful.zip", "MyGui.zip"));
		assertTrue(PackDefaults.applyFirstRun(c, packs, PACK, true));
		assertEquals(Arrays.asList(PACK, "Faithful.zip", "MyGui.zip"), packs, "lowest priority, player's packs untouched");
		assertTrue(c.packEnabledBySwoop());
		assertTrue(c.packDefaultApplied());
	}

	@Test
	void onlyOnce() {
		SwoopConfig c = config();
		List<String> packs = new ArrayList<>();
		PackDefaults.applyFirstRun(c, packs, PACK, true);
		packs.clear(); // the player turned it off
		assertFalse(PackDefaults.applyFirstRun(c, packs, PACK, true));
		assertTrue(packs.isEmpty());
	}

	@Test
	void classicAndAlreadyEnabledAreLeftAlone() {
		SwoopConfig classic = config();
		classic.setTheme(UiTheme.CLASSIC);
		List<String> none = new ArrayList<>();
		assertFalse(PackDefaults.applyFirstRun(classic, none, PACK, true));
		assertTrue(none.isEmpty());

		SwoopConfig mine = config();
		List<String> already = new ArrayList<>(Arrays.asList(PACK));
		assertFalse(PackDefaults.applyFirstRun(mine, already, PACK, true));
		assertFalse(mine.packEnabledBySwoop(), "the player turned it on, so it's theirs");
		assertFalse(PackDefaults.shouldOfferDisable(mine, already, PACK));
		assertFalse(PackDefaults.disable(mine, already, PACK));
		assertEquals(Arrays.asList(PACK), already);
	}

	@Test
	void missingPackRetriesLater() {
		SwoopConfig c = config();
		List<String> packs = new ArrayList<>();
		assertFalse(PackDefaults.applyFirstRun(c, packs, PACK, false));
		assertFalse(c.packDefaultApplied());
		assertTrue(PackDefaults.applyFirstRun(c, packs, PACK, true));
	}

	@Test
	void disableOnlyTouchesOurPack() {
		SwoopConfig c = config();
		List<String> packs = new ArrayList<>(Arrays.asList("Faithful.zip"));
		PackDefaults.applyFirstRun(c, packs, PACK, true);
		assertTrue(PackDefaults.shouldOfferDisable(c, packs, PACK));
		assertTrue(PackDefaults.disable(c, packs, PACK));
		assertEquals(Arrays.asList("Faithful.zip"), packs);
		assertFalse(PackDefaults.shouldOfferDisable(c, packs, PACK));
	}
}
