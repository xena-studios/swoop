package com.swoopclient.common.hud;

/**
 * Joined strings ("X" + ": ", value + " " + label) for text drawn every frame: the same parts
 * give back the same joined {@code String} without building it again, so a HUD frame that shows
 * what the last one did joins nothing. Direct-mapped by the parts' hashes (which strings
 * cache); a miss joins and replaces the entry. One instance per thread (the render thread).
 */
public final class JoinCache {
	private final String[] as;
	private final String[] bs;
	private final String[] joined;
	private final int mask;

	/** @param size number of entries, rounded up to a power of two */
	public JoinCache(int size) {
		int n = Integer.highestOneBit(Math.max(2, size - 1)) << 1;
		as = new String[n];
		bs = new String[n];
		joined = new String[n];
		mask = n - 1;
	}

	/** {@code a + b}. */
	public String of(String a, String b) {
		if (b.isEmpty()) {
			return a;
		}
		if (a.isEmpty()) {
			return b;
		}
		int h = a.hashCode() * 31 + b.hashCode();
		int i = (h ^ (h >>> 16)) & mask;
		String ka = as[i];
		String kb = bs[i];
		if (ka != null && (ka == a || ka.equals(a)) && (kb == b || kb.equals(b))) {
			return joined[i];
		}
		String j = a.concat(b);
		as[i] = a;
		bs[i] = b;
		joined[i] = j;
		return j;
	}

	/** {@code a + b + c}. */
	public String of(String a, String b, String c) {
		return of(of(a, b), c);
	}
}
