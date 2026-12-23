package com.swoopclient.mc.perf.dev;

import com.swoopclient.mc.perf.Perf;

import java.util.HashSet;
import java.util.Set;

/**
 * Dev only (left out of release jars): SWOOP_PERF overrides the player's performance settings for
 * benchmarks and the pixel check, as a comma list of module ids, "all" or "none".
 */
public final class DevPerf {
	private DevPerf() {
	}

	public static void applyOverride() {
		String env = System.getenv("SWOOP_PERF");
		if (env == null || env.trim().isEmpty()) {
			return;
		}
		Set<String> ids = new HashSet<String>();
		for (String s : env.split(",")) {
			if (!s.trim().isEmpty() && !s.trim().equals("none")) {
				ids.add(s.trim());
			}
		}
		Perf.setOverride(ids);
	}
}
