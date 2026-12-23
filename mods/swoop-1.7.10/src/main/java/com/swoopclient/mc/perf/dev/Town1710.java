package com.swoopclient.mc.perf.dev;

import net.minecraft.block.Block;
import net.minecraft.block.Blocks;
import net.minecraft.entity.Entity;
import net.minecraft.entity.attribute.EntityAttributes;
import net.minecraft.entity.passive.VillagerEntity;
import net.minecraft.entity.vehicle.AbstractMinecartEntity;
import net.minecraft.server.MinecraftServer;
import net.minecraft.world.World;

import java.util.ArrayList;
import java.util.List;

/**
 * Development only: the benchmark's town scene on 1.7.10 (Bench builds it with commands on
 * 1.8.9). 1.7.10 has no /fill, no spectator mode, no armour stands and no NoAI tag, so the same
 * layout is built here, on the server thread: the stone platform, 99 closed houses with 4 chests
 * each, 2 villagers (standing still) and 2 minecarts in place of the armour stands, 50 minecarts
 * on the streets in place of the villagers there (a villager in the open would turn its head and
 * change the screenshots), and the glass, stained glass, ice and leaves on the roofs.
 */
public final class Town1710 {
	/** Work for the integrated server's thread (1.7.10's server has no task queue). */
	private static final List<Runnable> TASKS = new ArrayList<Runnable>();

	private Town1710() {
	}

	/** Start of each integrated server tick. */
	public static void serverTick() {
		List<Runnable> run;
		synchronized (TASKS) {
			if (TASKS.isEmpty()) {
				return;
			}
			run = new ArrayList<Runnable>(TASKS);
			TASKS.clear();
		}
		for (Runnable r : run) {
			r.run();
		}
	}

	public static void submit(Runnable task) {
		synchronized (TASKS) {
			TASKS.add(task);
		}
	}

	/** The commands 1.7.10 has, then the build. Returns the number of houses. */
	public static int build(final MinecraftServer server, final String name, final int bx, final int bz, final int cameraY,
			final boolean terrain) {
		final List<String> cmds = new ArrayList<String>();
		cmds.add("gamerule doDaylightCycle false");
		cmds.add("gamerule doMobSpawning false");
		cmds.add("gamerule commandBlockOutput false");
		cmds.add("time set 6000");
		cmds.add("weather clear 100000");
		cmds.add("achievement give achievement.openInventory " + name); // no tutorial toast in the shots
		cmds.add("gamemode 1 " + name); // no spectator mode in 1.7: creative, and Bench pins the camera
		cmds.add("tp " + name + " " + (bx + 0.5) + " " + cameraY + " " + (bz + 0.5));
		int houses = 0;
		for (int i = 0; i < 10; i++) {
			for (int j = 0; j < 10; j++) {
				int x0 = bx - 45 + i * 9;
				int z0 = bz - 45 + j * 9;
				if (!(x0 <= bx && bx <= x0 + 6 && z0 <= bz && bz <= z0 + 6)) {
					houses++;
				}
			}
		}
		submit(new Runnable() {
			@Override
			public void run() {
				for (String c : cmds) {
					server.getCommandManager().execute(server, c);
				}
				if (!terrain) {
					town(server.worlds[0], bx, bz);
				}
			}
		});
		return terrain ? 0 : houses;
	}

	private static void town(World w, int bx, int bz) {
		fill(w, bx - 46, 99, bz - 46, bx + 46, 99, bz + 46, Blocks.STONE, 0, false);
		for (int i = 0; i < 10; i++) {
			for (int j = 0; j < 10; j++) {
				int x0 = bx - 45 + i * 9;
				int z0 = bz - 45 + j * 9;
				if (x0 <= bx && bx <= x0 + 6 && z0 <= bz && bz <= z0 + 6) {
					continue; // the camera's own spot stays open
				}
				fill(w, x0, 100, z0, x0 + 6, 104, z0 + 6, Blocks.STONE, 0, true);
				int[][] corners = {{1, 1}, {5, 1}, {1, 5}, {5, 5}};
				for (int[] c : corners) {
					w.setBlock(x0 + c[0], 101, z0 + c[1], Blocks.CHEST, 0, 2);
				}
				villager(w, x0 + 3, 101, z0 + 2);
				villager(w, x0 + 3, 101, z0 + 4);
				minecart(w, x0 + 2, 101, z0 + 3);
				minecart(w, x0 + 4, 101, z0 + 3);
			}
		}
		for (int k = 0; k < 50; k++) {
			minecart(w, bx - 45 + (k % 10) * 9 + 7, 100, bz - 45 + (k / 10) * 18 + 3);
		}
		for (int a = 0; a < 8; a++) {
			double t = Math.toRadians(a * 45 + 90);
			int gx = bx + (int) Math.round(-Math.sin(t) * 13);
			int gz = bz + (int) Math.round(Math.cos(t) * 13);
			fill(w, gx - 1, 105, gz - 1, gx + 1, 105, gz + 1, Blocks.GLASS, 0, false);
			fill(w, gx - 1, 106, gz - 1, gx + 1, 107, gz + 1, Blocks.STAINED_GLASS, a * 2, false);
			w.setBlock(gx, 106, gz, Blocks.ICE, 0, 2);
			fill(w, gx + 2, 105, gz - 1, gx + 2, 107, gz + 1, Blocks.LEAVES, 4, false); // 4: never decays
		}
	}

	private static void fill(World w, int x0, int y0, int z0, int x1, int y1, int z1, Block block, int meta, boolean hollow) {
		for (int x = x0; x <= x1; x++) {
			for (int y = y0; y <= y1; y++) {
				for (int z = z0; z <= z1; z++) {
					boolean edge = x == x0 || x == x1 || y == y0 || y == y1 || z == z0 || z == z1;
					w.setBlock(x, y, z, hollow && !edge ? Blocks.AIR : block, hollow && !edge ? 0 : meta, 2);
				}
			}
		}
	}

	private static void villager(World w, int x, int y, int z) {
		VillagerEntity v = new VillagerEntity(w, 0);
		v.refreshPositionAndAngles(x + 0.5, y, z + 0.5, 0, 0);
		v.getAttributeContainer().get(EntityAttributes.GENERIC_MOVEMENT_SPEED).setBaseValue(0);
		w.spawnEntity(v);
	}

	private static void minecart(World w, int x, int y, int z) {
		Entity m = AbstractMinecartEntity.method_5410(w, x + 0.5, y, z + 0.5, 0);
		w.spawnEntity(m);
	}
}
