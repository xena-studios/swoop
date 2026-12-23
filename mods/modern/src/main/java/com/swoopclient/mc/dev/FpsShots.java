package com.swoopclient.mc.dev;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Opts;
import net.minecraft.client.Minecraft;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=fps}, launched with {@code --server}): once in the
 * world, a fixed view (render distance 8, from (0, 100, 0) looking north-west and down over the
 * terrain; no frame cap, vsync off), 15 s for chunks to load, then the frame rate sampled every second for 30 s:
 * "SWOOP-FPS avg=.. min=.. max=..". For comparing performance mods on versions without the
 * benchmark mod (docs/perf.md, "1.13.2").
 */
final class FpsShots {
	private int ticks;
	private int samples;
	private long sum;
	private int min = Integer.MAX_VALUE;
	private int max;

	/** One tick; false when done. */
	boolean tick(Minecraft client) {
		if (client.player == null) {
			return true;
		}
		ticks++;
		if (ticks == 40) {
			Opts.setRenderDistance(8);
			Opts.setVsync(false);
			Opts.setFramerateLimit(260); // unlimited
			Mc.command("gamemode spectator");
			Mc.command("tp @s 0 100 0 -45 30");
			Mc.command("time set 6000");
			Mc.command("gamerule doDaylightCycle false");
			Mc.command("weather clear");
		}
		if (ticks > 40) {
			Mc.setRotation(client.player, -45, 30);
		}
		if (ticks > 340 && ticks % 20 == 0) {
			int fps = Mc.fps();
			samples++;
			sum += fps;
			min = Math.min(min, fps);
			max = Math.max(max, fps);
		}
		if (samples >= 30) {
			SwoopCore.LOG.info("SWOOP-FPS avg={} min={} max={} samples={}", sum / samples, min, max, samples);
			return false;
		}
		return true;
	}
}
