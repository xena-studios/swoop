package com.swoopclient.common;

import java.util.List;

/**
 * The rules for Swoop's own resource pack, kept free of Minecraft so they can be tested.
 * {@code enabledPacks} is Minecraft's enabled-pack list, lowest priority first (the last entry
 * wins), so adding at index 0 keeps every pack the player chose above Swoop's.
 */
public final class PackDefaults {
	private PackDefaults() {
	}

	/**
	 * First run only: with the Swoop theme, turn the Swoop pack on underneath the player's packs.
	 * Returns true if {@code enabledPacks} changed. Packs the player enabled are never touched.
	 */
	public static boolean applyFirstRun(SwoopConfig config, List<String> enabledPacks, String pack, boolean packInstalled) {
		if (config.packDefaultApplied() || !packInstalled) {
			return false; // done before, or no pack yet: try again next start
		}
		config.setPackDefaultApplied(true);
		if (!config.theme().ownScreens() || enabledPacks.contains(pack)) {
			return false; // Minecraft-style players opted out; or the player already turned it on themselves
		}
		enabledPacks.add(0, pack);
		config.setPackEnabledBySwoop(true);
		return true;
	}

	/** Offer to turn the pack off (when switching to Classic) only if Swoop turned it on and it's still on. */
	public static boolean shouldOfferDisable(SwoopConfig config, List<String> enabledPacks, String pack) {
		return config.packEnabledBySwoop() && enabledPacks.contains(pack);
	}

	/** Turn off the pack Swoop turned on. Returns true if {@code enabledPacks} changed. */
	public static boolean disable(SwoopConfig config, List<String> enabledPacks, String pack) {
		if (!config.packEnabledBySwoop()) {
			return false;
		}
		config.setPackEnabledBySwoop(false);
		return enabledPacks.remove(pack);
	}
}
