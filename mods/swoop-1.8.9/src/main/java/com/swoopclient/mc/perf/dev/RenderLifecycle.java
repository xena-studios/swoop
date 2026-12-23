package com.swoopclient.mc.perf.dev;

import com.swoopclient.mc.perf.Perf;
import com.swoopclient.mc.perf.render.RegionRenderer;
import net.minecraft.client.MinecraftClient;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
import org.lwjgl.opengl.GL11;

import java.util.Arrays;
import java.util.HashSet;

/**
 * Dev only ({@code SWOOP_BENCH_MODE=lifecycle}): puts perf.renderer through everything that
 * resets the world renderer and logs region and buffer counts plus GL errors after each step,
 * so leaks and stale buffers show up in the log ("lifecycle …" lines).
 */
public final class RenderLifecycle {
	private static final Logger LOG = LogManager.getLogger("Swoop");
	private static final int STEP = 80;
	private static final String[] STEPS = {
			"start", "render distance 6", "render distance 12", "renderer reload (F3+A)",
			"resource reload", "module off", "module on", "end"};
	private static boolean done;
	private static int failures;

	private RenderLifecycle() {
	}

	public static boolean done() {
		return done;
	}

	public static void run(MinecraftClient client, int t) {
		if (t % STEP != 0 || done) {
			return;
		}
		int step = t / STEP;
		// Log the state the previous step left, then start the next one.
		int err = GL11.glGetError();
		String stats = RegionRenderer.stats();
		LOG.info("[bench] lifecycle after '" + STEPS[Math.min(step, STEPS.length - 1)] + "': " + stats
				+ " | active " + RegionRenderer.active() + " | gl error " + err + " | " + client.worldRenderer.getChunksDebugString());
		if (err != 0) {
			failures++;
		}
		switch (step) {
			case 0: client.options.viewDistance = 6; break;
			case 1: client.options.viewDistance = 12; break;
			case 2: client.worldRenderer.reload(); break;
			case 3: client.reloadResources(); break;
			case 4: Perf.setOverride(new HashSet<String>(Arrays.asList("perf.entityculling", "perf.chunks", "perf.memory"))); break;
			case 5:
				if (RegionRenderer.liveBuffers() != 0) {
					failures++;
					LOG.info("[bench] lifecycle LEAK: " + RegionRenderer.liveBuffers() + " buffers still live with the module off");
				}
				Perf.setOverride(new HashSet<String>(Arrays.asList("all")));
				break;
			default:
				LOG.info("[bench] lifecycle " + (failures == 0 ? "PASS" : "FAIL (" + failures + ")"));
				done = true;
		}
	}
}
