package com.swoopclient.mc.perf.dev;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.screens.TitleScreen;

/**
 * Development only (left out of release jars), 1.14 and 1.15: a short walk of the performance
 * settings. With {@code SWOOP_PERF_SHOTS=1} it waits for the title screen, opens Swoop's settings
 * on the Performance section ({@code screenshots/perf-settings.png}), turns entity culling off and
 * on again, checking swoop.json each time, and quits. No OS input.
 */
public final class PerfShots {
	public static final boolean ENABLED = "1".equals(System.getenv("SWOOP_PERF_SHOTS")) || "world".equals(System.getenv("SWOOP_PERF_SHOTS"));
	/** {@code SWOOP_PERF_SHOTS=world}: afterwards a superflat world with a boxed and an open villager, culling logged. */
	private static final boolean WORLD = "world".equals(System.getenv("SWOOP_PERF_SHOTS"));
	private static int ticks;
	private static int step;
	private static int boxX, boxZ;

	private PerfShots() {
	}

	public static void tick(Minecraft c) {
		ticks++;
		c.options.pauseOnLostFocus = false;
		switch (step) {
			case 0:
				if (c.screen instanceof TitleScreen && c.getOverlay() == null) {
					if (ticks > 60) {
						next();
					}
				} else {
					ticks = 0;
				}
				break;
			case 1:
				c.setScreen(new SwoopSettingsScreen(c.screen, Category.PERFORMANCE));
				next();
				break;
			case 2:
				if (ticks == 30) {
					save(c, "perf-settings");
					log("states " + states() + ", mixins applied: "
							+ (com.swoopclient.mc.perf.EntityCulling.Cullable.class.isAssignableFrom(net.minecraft.world.entity.Entity.class)
							&& com.swoopclient.mc.perf.EntityCulling.Cullable.class.isAssignableFrom(net.minecraft.world.level.block.entity.BlockEntity.class)));
					toggle();
					toggle();
				}
				if (ticks == 40) {
					c.setScreen(null);
					if (WORLD) {
						log("opening a superflat world");
						step = 30;
						ticks = 0;
						c.selectLevel("swoop-perfshots", "swoop-perfshots", new net.minecraft.world.level.LevelSettings(1L,
								net.minecraft.world.level.GameType.CREATIVE, false, false, net.minecraft.world.level.LevelType.FLAT)
								.enableSinglePlayerCommands());
						return;
					}
					log("done");
					c.stop();
					step = 99;
				}
				break;
			case 30: // In a world: a villager and a chest in a closed stone box, one villager in the open
				if (c.player == null || c.level == null || c.getSingleplayerServer() == null) {
					ticks = 0;
					break;
				}
				if (ticks == 40) {
					net.minecraft.core.BlockPos p = new net.minecraft.core.BlockPos(c.player);
					int x = p.getX() + 12, y = p.getY(), z = p.getZ();
					boxX = x;
					boxZ = z;
					String name = c.player.getScoreboardName();
					String[] cmds = {
							"gamerule doMobSpawning false",
							"fill " + (x - 2) + " " + y + " " + (z - 2) + " " + (x + 2) + " " + (y + 4) + " " + (z + 2) + " minecraft:stone hollow",
							"summon minecraft:villager " + x + " " + (y + 1) + " " + z + " {NoAI:1b}",
							"setblock " + (x + 1) + " " + (y + 1) + " " + (z + 1) + " minecraft:chest",
							"summon minecraft:villager " + (x - 6) + " " + y + " " + (z + 5) + " {NoAI:1b}",
							"tp " + name + " " + (x - 12) + " " + (y + 2) + " " + z + " -90 0"};
					final net.minecraft.client.server.IntegratedServer server = c.getSingleplayerServer();
					server.execute(() -> {
						for (String cmd : cmds) {
							server.getCommands().performCommand(server.createCommandSourceStack(), cmd);
						}
					});
				}
				if (ticks == 140) {
					int boxed = 0, open = 0, culledBoxed = 0, culledOpen = 0, chests = 0, culledChests = 0;
					for (net.minecraft.world.entity.Entity e : c.level.entitiesForRendering()) {
						boolean culled = ((com.swoopclient.mc.perf.EntityCulling.Cullable) e).swoop$isCulled();
						if (!(e instanceof net.minecraft.world.entity.npc.Villager)) {
							continue;
						}
						net.minecraft.world.phys.AABB b = e.getBoundingBox();
						double ex = (b.minX + b.maxX) / 2, ez = (b.minZ + b.maxZ) / 2;
						if (Math.abs(ex - boxX - 0.5) < 2.5 && Math.abs(ez - boxZ - 0.5) < 2.5) {
							boxed++;
							culledBoxed += culled ? 1 : 0;
						} else {
							open++;
							culledOpen += culled ? 1 : 0;
						}
					}
					for (net.minecraft.world.level.block.entity.BlockEntity be : c.level.blockEntityList) {
						chests++;
						culledChests += ((com.swoopclient.mc.perf.EntityCulling.Cullable) be).swoop$isCulled() ? 1 : 0;
					}
					log("in world: boxed villager " + culledBoxed + "/" + boxed + " culled, open villager " + culledOpen + "/" + open
							+ " culled, chests " + culledChests + "/" + chests + " culled");
					save(c, "perf-world");
				}
				if (ticks == 160) {
					log("done");
					c.stop();
					step = 99;
				}
				break;
			default:
				break;
		}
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

	/** Saves the last frame to screenshots/<file>.png. */
	public static void save(Minecraft c, String file) {
		//? if >=1.15 {
		com.mojang.blaze3d.platform.Window w = c.getWindow();
		//?} else {
		/*com.mojang.blaze3d.platform.Window w = c.window;
		*///?}
		Screenshot.grab(c.gameDirectory, file + ".png", w.getWidth(), w.getHeight(), c.getMainRenderTarget(), msg -> {
		});
	}
}
