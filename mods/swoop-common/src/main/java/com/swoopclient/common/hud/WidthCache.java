package com.swoopclient.common.hud;

/**
 * Text widths by string, for text measured every frame (HUD values, labels). Direct-mapped:
 * a lookup or a store allocates nothing, and a string that collides with another simply
 * replaces it. Clear it whenever the font changes.
 */
public final class WidthCache {
	/** Returned by {@link #get} for a string not in the cache. */
	public static final int MISSING = Integer.MIN_VALUE;

	private final String[] keys;
	private final int[] widths;
	private final int mask;

	/** @param size number of entries, rounded up to a power of two */
	public WidthCache(int size) {
		int n = Integer.highestOneBit(Math.max(2, size - 1)) << 1;
		keys = new String[n];
		widths = new int[n];
		mask = n - 1;
	}

	public int get(String s) {
		int i = spread(s.hashCode()) & mask;
		String k = keys[i];
		return k != null && (k == s || k.equals(s)) ? widths[i] : MISSING;
	}

	public void put(String s, int width) {
		int i = spread(s.hashCode()) & mask;
		keys[i] = s;
		widths[i] = width;
	}

	public void clear() {
		java.util.Arrays.fill(keys, null);
	}

	private static int spread(int h) {
		return h ^ (h >>> 16);
	}
}
