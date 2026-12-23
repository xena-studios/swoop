package com.swoopclient.common.cosmetics;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Another player's Swoop cosmetics and badge, as the public lookup answered them
 * ({@code GET /v1/players/cosmetics}, docs/swoop-api.md). Immutable.
 */
public final class PlayerCosmetics {
	/** A player the lookup doesn't list: not on Swoop and wearing nothing. */
	public static final PlayerCosmetics NONE = new PlayerCosmetics(false, Collections.<String, String>emptyMap());

	private final boolean badge;
	private final Map<String, String> equipped;

	public PlayerCosmetics(boolean badge, Map<String, String> equipped) {
		this.badge = badge;
		this.equipped = equipped == null || equipped.isEmpty() ? Collections.<String, String>emptyMap()
				: Collections.unmodifiableMap(new LinkedHashMap<String, String>(equipped));
	}

	/** Whether to show the Swoop badge (they use Swoop and haven't turned it off). */
	public boolean badge() {
		return badge;
	}

	/** Item ids by slot ({@code cape}, {@code wings}, ...). */
	public Map<String, String> equipped() {
		return equipped;
	}

	/** The item in this slot, or null. */
	public String equipped(String slot) {
		return equipped.get(slot);
	}

	@Override
	public boolean equals(Object o) {
		if (!(o instanceof PlayerCosmetics)) {
			return false;
		}
		PlayerCosmetics p = (PlayerCosmetics) o;
		return badge == p.badge && equipped.equals(p.equipped);
	}

	@Override
	public int hashCode() {
		return equipped.hashCode() * 31 + (badge ? 1 : 0);
	}

	@Override
	public String toString() {
		return "PlayerCosmetics{badge=" + badge + ", equipped=" + equipped + "}";
	}
}
