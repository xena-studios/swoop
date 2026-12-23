package com.swoopclient.mc.perf;

import com.swoopclient.mc.core.BuildFlags;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.perf.dev.DevPerf;

import net.minecraft.util.math.Direction;

import java.util.Set;

/**
 * Swoop Core's performance modules on 1.7.10 to 1.12.2 (docs/perf.md). Each one is a small, reversible change behind its own
 * toggle, kept only if the dev benchmark (scripts/perf-check.sh, docs/perf.md) shows it helps and
 * the pixel check shows it changes nothing on screen. None is server-blockable:
 * they change how fast the game draws, never what a player can see.
 */
public final class Perf {
	/** Dev builds only (see {@link DevPerf}): forces modules on or off for benchmarks. Null in play. */
	private static Set<String> override;

	public static Module entityCulling;
	public static Module chunks;
	public static Module memory;
	public static Module renderer;
	private static BoolSetting rendererFaceCulling;

	/** {@code Direction.values()} copies its array on every call; hot loops use this one instead. */
	public static final Direction[] DIRECTIONS = Direction.values();

	private Perf() {
	}

	/** Called once by {@link SwoopCore#init()}, by name: Forge 1.7.10's Core comes without this package. */
	public static void register(Modules modules) {
		if (BuildFlags.DEV) {
			DevPerf.applyOverride();
		}
		entityCulling = add(modules, "perf.entityculling", "Entity culling",
				"Skips drawing mobs, chests and signs hidden behind walls.");
		// 1.7.10 has none of the chunk bookkeeping perf.chunks trims (1.8's visibility search).
		//? if >=1.8 {
		chunks = add(modules, "perf.chunks", "Faster chunk handling",
				"Less per-frame chunk bookkeeping: lighter on the CPU.");
		//?}
		memory = add(modules, "perf.memory", "Less garbage",
				"Less throwaway data each frame, for fewer stutters.");
		renderer = add(modules, "perf.renderer", "Faster terrain drawing",
				"Draws the world in large batches, not piece by piece.");
		rendererFaceCulling = renderer.add(new BoolSetting("faceCulling", "Skip hidden faces", true)
				.<BoolSetting>describe("Leaves out block faces turned away from you."));
		String other = OptiFine.replacement();
		if (other != null) { // OptiFine or Angelica renders its own way; these mixins are skipped (PerfMixinPlugin)
			for (Module m : new Module[] {entityCulling, chunks, memory, renderer}) {
				if (m == null) {
					continue;
				}
				m.setProvidedBy(other);
			}
			SwoopCore.LOGGER.info(other + " is installed: Swoop's performance modules and renderer stand aside");
		} else if (OptiFine.ENTITY_CULLING != null) {
			entityCulling.setProvidedBy(OptiFine.ENTITY_CULLING);
			SwoopCore.LOGGER.info(OptiFine.ENTITY_CULLING + " is installed: Swoop's entity culling stands aside");
		}
	}

	private static Module add(Modules modules, String id, String name, String description) {
		return modules.register(new Module(id, name, Category.PERFORMANCE, true).describe(description).notServerBlockable());
	}

	/** perf.renderer's face-group skipping (on unless turned off, or overridden for dev runs). */
	public static boolean rendererFaceCulling() {
		Set<String> o = override;
		if (o != null && o.contains("perf.renderer.nofaces")) {
			return false;
		}
		return rendererFaceCulling == null || rendererFaceCulling.isOn();
	}

	public static boolean memory() {
		return on(memory);
	}

	/** Whether a performance module should run (honours the dev override). */
	public static boolean on(Module module) {
		if (module == null || module.providedBy() != null) {
			return false; // another mod does this job; its mixins may be skipped (PerfMixinPlugin)
		}
		Set<String> o = override;
		if (o != null) {
			return o.contains("all") || o.contains(module.id());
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
