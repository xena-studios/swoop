package com.swoopclient.mc.perf.dev;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.perf.EntityCulling;
import com.swoopclient.mc.perf.PerfMc;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;

/**
 * Development only (left out of release jars), Forge 1.17.1 and 1.20.3 to 26.4.1: the walk of
 * the performance settings (the 1.14/1.15 {@code PerfShots}'s counterpart).
 * <ul>
 *   <li>{@code SWOOP_PERF_SHOTS=1}: waits for the title screen, opens Swoop's settings on the
 *   Performance section ({@code perf-settings}), turns entity culling off and on again, checking
 *   swoop.json each time, and quits.</li>
 *   <li>{@code SWOOP_PERF_SHOTS=world}, launched straight into the benchmark server (the town of
 *   scripts/perf-check-forge.sh): once the town has arrived, it logs how many villagers and chests
 *   inside the closed houses are culled, and how many on the open streets, and saves a shot.</li>
 * </ul>
 * Shots go to {@code screenshots/perf-*.png}. No OS input: it calls what a click would.
 */
public final class PerfWalk {
	public static final boolean ENABLED = "1".equals(System.getenv("SWOOP_PERF_SHOTS")) || "world".equals(System.getenv("SWOOP_PERF_SHOTS"));
	private static final boolean WORLD = "world".equals(System.getenv("SWOOP_PERF_SHOTS"));
	private static int ticks;
	private static int step;

	private PerfWalk() {
	}

	public static void tick(Minecraft c) {
		ticks++;
		c.options.pauseOnLostFocus = false;
		if (WORLD) {
			world(c);
			return;
		}
		Screen screen = PerfMc.screen(c);
		switch (step) {
			case 0:
				if (screen instanceof TitleScreen && !PerfMc.loading(c)) {
					if (ticks > 60) {
						next();
					}
				} else {
					ticks = 0;
				}
				break;
			case 1:
				PerfMc.setScreen(c, new SwoopSettingsScreen(screen, Category.PERFORMANCE));
				next();
				break;
			case 2:
				if (ticks == 30) {
					ServerBench.save(c, "perf-settings");
					log("states " + states() + ", mixins applied: " + (EntityCulling.Cullable.class.isAssignableFrom(net.minecraft.world.entity.Entity.class)
							&& EntityCulling.Cullable.class.isAssignableFrom(net.minecraft.world.level.block.entity.BlockEntity.class)));
					toggle();
					toggle();
				}
				if (ticks == 40) {
					log("done");
					c.stop();
					next();
				}
				break;
			default:
				break;
		}
	}

	/**
	 * In the benchmark's town: houses are 7x7 stone boxes on a 9-block grid from (-45, -45), with
	 * two villagers and four chests inside each; the streets between them hold 50 villagers and 50
	 * chests in the open.
	 */
	private static void world(Minecraft c) {
		if (c.player == null || c.level == null) {
			ticks = 0;
			return;
		}
		if (PerfMc.screen(c) != null) {
			PerfMc.setScreen(c, null);
		}
		ServerBench.pinForWalk(c); // over the town, where the benchmark looks from
		if (ticks == 400) {
			int boxed = 0, open = 0, culledBoxed = 0, culledOpen = 0, all = 0;
			java.util.Set<String> kinds = new java.util.TreeSet<String>();
			for (net.minecraft.world.entity.Entity e : c.level.entitiesForRendering()) {
				all++;
				kinds.add(e.getClass().getSimpleName());
				if (!e.getClass().getSimpleName().contains("Villager")) { // Mojang's class names at run time on every Forge node
					continue;
				}
				boolean culled = ((EntityCulling.Cullable) e).swoop$isCulled();
				if (inHouse(e.getBoundingBox().getCenter().x, e.getBoundingBox().getCenter().z)) {
					boxed++;
					culledBoxed += culled ? 1 : 0;
				} else {
					open++;
					culledOpen += culled ? 1 : 0;
				}
			}
			int chestsIn = 0, chestsOut = 0, culledIn = 0, culledOut = 0;
			int cx = c.player.blockPosition().getX() >> 4, cz = c.player.blockPosition().getZ() >> 4;
			for (int i = -4; i <= 4; i++) {
				for (int j = -4; j <= 4; j++) {
					for (net.minecraft.world.level.block.entity.BlockEntity be : c.level.getChunk(cx + i, cz + j).getBlockEntities().values()) {
						boolean culled = ((EntityCulling.Cullable) be).swoop$isCulled();
						if (inHouse(be.getBlockPos().getX() + 0.5, be.getBlockPos().getZ() + 0.5)) {
							chestsIn++;
							culledIn += culled ? 1 : 0;
						} else {
							chestsOut++;
							culledOut += culled ? 1 : 0;
						}
					}
				}
			}
			log("in world: villagers in houses " + culledBoxed + "/" + boxed + " culled, on the streets " + culledOpen + "/" + open
					+ " culled; chests in houses " + culledIn + "/" + chestsIn + " culled, on the streets " + culledOut + "/" + chestsOut
					+ " culled; " + all + " entities " + kinds + "; states " + states());
			ServerBench.save(c, "perf-world");
		}
		if (ticks == 440) {
			log("done");
			c.stop();
		}
	}

	private static boolean inHouse(double x, double z) {
		int rx = Math.floorMod((int) Math.floor(x) + 45, 9), rz = Math.floorMod((int) Math.floor(z) + 45, 9);
		return rx >= 1 && rx <= 5 && rz >= 1 && rz <= 5 && Math.abs(x) < 46 && Math.abs(z) < 46;
	}

	private static void next() {
		step++;
		ticks = 0;
	}

	private static String states() {
		StringBuilder b = new StringBuilder();
		for (Module m : SwoopCore.MODULES.in(Category.PERFORMANCE)) {
			b.append(m.id()).append('=').append(m.isActive() ? "on" : m.providedBy() != null ? "provided by " + m.providedBy() : "off").append(' ');
		}
		return b.toString().trim();
	}

	/** Turns entity culling over as its switch does, and says what swoop.json has then. */
	private static void toggle() {
		Module m = SwoopCore.MODULES.get("perf.entityculling");
		m.setUserEnabled(!m.isUserEnabled());
		SwoopCore.saveConfig();
		String file;
		try {
			String text = new String(java.nio.file.Files.readAllBytes(SwoopCore.config().file().toPath()), "UTF-8");
			file = String.valueOf(new com.google.gson.JsonParser().parse(text).getAsJsonObject().getAsJsonObject("modules").getAsJsonObject(m.id()));
		} catch (Exception e) {
			file = "unreadable (" + e + ")";
		}
		log("toggled: " + states() + " | file " + file);
	}

	private static void log(String msg) {
		SwoopCore.LOG.info("[perfshots] {}", msg);
	}
}
