package com.swoopclient.mc.perf.dev;

/**
 * Dev only: whether this run is a benchmark. A class of its own, with no game types, so the
 * mixin plugin can ask before the game's classes load.
 */
public final class BenchFlag {
	private BenchFlag() {
	}

	public static boolean on() {
		String label = System.getenv("SWOOP_BENCH");
		return label != null && !label.isEmpty();
	}
}
