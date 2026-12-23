package com.swoopclient.mc.perf;

import com.swoopclient.mc.core.BuildFlags;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.perf.dev.DevPerf;

import java.util.Set;

/**
 * Swoop Core's performance modules (1.14.x and 1.15.2; on Forge also 1.17.1 and 1.20.3 to 26.4.1). Each one is a small, reversible change
 * behind its own toggle, kept only if the benchmark (scripts/perf-check-modern.sh, docs/perf.md)
 * shows it helps and the pixel check shows it changes nothing on screen. None is server-blockable:
 * they change how fast the game draws, never what a player can see. The ids match 1.8.9's, so a
 * profile or the launcher's crash safety reads them the same way.
 */
public final class Perf {
	/** Dev builds only (see {@link DevPerf}): forces modules on or off for benchmarks. Null in play. */
	private static Set<String> override;
	/** The modules the override turns on, looked up once: {@link #on} runs for every entity and section every frame. */
	private static Set<Module> forcedOn;

	public static Module entityCulling;
	public static Module chunks;

	private Perf() {
	}

	/** Called once by {@link SwoopCore#init()}, by name: only some versions' Cores have this package. */
	public static void register(Modules modules) {
		if (BuildFlags.DEV) {
			DevPerf.applyOverride();
		}
		entityCulling = add(modules, "perf.entityculling", "Entity culling",
				"Skips drawing mobs, chests and signs hidden behind walls.");
		//? if <1.18 {
		/*// The visibility search's per-section bookkeeping (1.14 to 1.17; from 1.18 the search runs
		// off the client thread, so there's nothing to win there).
		chunks = add(modules, "perf.chunks", "Faster chunk handling",
				"Less per-frame chunk bookkeeping: lighter on the CPU.");
		*///?}
		if (OptiFine.PRESENT) { // OptiFine renders its own way; these mixins are skipped (PerfMixinPlugin)
			for (Module m : modules.in(Category.PERFORMANCE)) {
				m.setProvidedBy("OptiFine");
			}
			SwoopCore.LOG.info("OptiFine is installed: Swoop's performance modules stand aside");
		} else if (PerfPlatform.modLoaded("entityculling")) {
			// tr7zw's Entity Culling does the same job (docs/perf.md): a player who adds it gets its culling.
			entityCulling.setProvidedBy("Entity Culling");
			SwoopCore.LOG.info("Entity Culling is installed: Swoop's entity culling stands aside");
		}
		if (override != null) {
			forcedOn = new java.util.HashSet<Module>();
			for (Module m : modules.in(Category.PERFORMANCE)) {
				if (override.contains("all") || override.contains(m.id())) {
					forcedOn.add(m);
				}
			}
		}
	}

	private static Module add(Modules modules, String id, String name, String description) {
		return modules.register(new Module(id, name, Category.PERFORMANCE, true).describe(description).notServerBlockable());
	}

	/** Whether a performance module should run (honours the dev override). */
	public static boolean on(Module module) {
		if (module == null) {
			return false;
		}
		if (module.providedBy() != null) {
			return false; // another mod does this job
		}
		if (forcedOn != null) {
			return forcedOn.contains(module);
		}
		return module.isActive();
	}

	/** The dev override, for logging; null in normal play. */
	public static String overrideDescription() {
		Set<String> o = override;
		return o == null ? null : String.valueOf(new java.util.TreeSet<String>(o));
	}

	/** Dev builds only. */
	public static void setOverride(Set<String> ids) {
		override = ids;
	}
}
