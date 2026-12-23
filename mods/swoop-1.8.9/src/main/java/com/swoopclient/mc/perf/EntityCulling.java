package com.swoopclient.mc.perf;

import net.minecraft.block.Block;
//? if >=1.8 {
import net.minecraft.block.BlockState;
//?}
import net.minecraft.block.entity.BlockEntity;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.entity.Entity;
import net.minecraft.entity.player.PlayerEntity;
//? if >=1.8 {
import net.minecraft.util.math.BlockPos;
//?}
import net.minecraft.util.math.Box;
import net.minecraft.world.chunk.Chunk;
import net.minecraft.world.chunk.ChunkSection;

import java.util.List;

/**
 * perf.entityculling: skip drawing mobs and block entities (chests, signs, skulls, ...) that
 * walls hide. Vanilla 1.8.9 only culls whole 16-block chunk sections, so everything inside a
 * house you're looking at is still drawn. Here a background thread casts rays from the camera to
 * each target's box through the block grid; a target is hidden only when every ray hits an
 * opaque full block first. Anything uncertain (unloaded chunks, camera inside a block, errors,
 * targets very close or far away) stays visible.
 *
 * <p>Never culled: players (their name tags show through walls in vanilla), named mobs, things
 * the camera rides, and entities that ignore the frustum (e.g. ender dragon parts).
 */
public final class EntityCulling {
	/** Implemented on Entity and BlockEntity by mixins. */
	public interface Cullable {
		boolean swoop$isCulled();

		void swoop$setCulled(boolean culled);
	}

	private static final double MIN_DISTANCE_SQ = 3 * 3;
	private static final double MAX_DISTANCE_SQ = 128 * 128;

	private static volatile Snapshot snapshot;
	private static volatile double camX, camY, camZ;
	private static volatile boolean running;
	private static Thread worker;
	private static boolean[] opaque;
	private static boolean wasOn;

	private EntityCulling() {
	}

	/** Whether this entity should be skipped this frame. */
	public static boolean hidden(Entity entity) {
		return Perf.on(Perf.entityCulling) && ((Cullable) entity).swoop$isCulled();
	}

	public static boolean hidden(BlockEntity blockEntity) {
		return Perf.on(Perf.entityCulling) && ((Cullable) blockEntity).swoop$isCulled();
	}

	/** Every frame: where the camera is (interpolated, eye height included). */
	public static void frame(MinecraftClient client, float tickDelta) {
		Entity cam = camera(client);
		if (cam == null) {
			return;
		}
		camX = cam.prevTickX + (cam.x - cam.prevTickX) * tickDelta;
		//? if <1.8 {
		/*camY = cam.prevTickY + (cam.y - cam.prevTickY) * tickDelta; // 1.7's camera entity's y is at the eyes
		*///?} else {
		camY = cam.prevTickY + (cam.y - cam.prevTickY) * tickDelta + cam.getEyeHeight();
		//?}
		camZ = cam.prevTickZ + (cam.z - cam.prevTickZ) * tickDelta;
	}

	/** Every client tick: hand the worker this tick's entities and block entities. */
	public static void tick(MinecraftClient client) {
		boolean on = Perf.on(Perf.entityCulling);
		ClientWorld world = client.world;
		if (!on || world == null) {
			if (wasOn) {
				clearFlags();
			}
			wasOn = false;
			snapshot = null;
			return;
		}
		wasOn = true;
		if (opaque == null) {
			opaque = buildOpacityTable();
		}
		Entity cam = camera(client);
		List<Entity> entities = world.getLoadedEntities();
		Entity[] es = new Entity[entities.size()];
		int n = 0;
		for (int i = 0; i < entities.size(); i++) {
			Entity e = entities.get(i);
			if (cullable(e, cam)) {
				es[n++] = e;
			} else if (((Cullable) e).swoop$isCulled()) {
				((Cullable) e).swoop$setCulled(false);
			}
		}
		List<BlockEntity> bes = world.blockEntities;
		BlockEntity[] bs = bes.toArray(new BlockEntity[bes.size()]);
		snapshot = new Snapshot(world, es, n, bs);
		ensureWorker();
	}

	/** The entity the camera follows. */
	private static Entity camera(MinecraftClient client) {
		//? if <1.8 {
		/*return client.field_6279;
		*///?} else {
		return client.getCameraEntity();
		//?}
	}

	private static boolean cullable(Entity e, Entity cam) {
		return !(e instanceof PlayerEntity)
				&& e != cam
				//? if >=1.9 {
				/*&& !e.hasPassenger(cam)
				&& e.getVehicle() != cam
				*///?} else {
				&& e.rider != cam
				&& e.vehicle != cam
				//?}
				&& !e.ignoreCameraFrustum
				//? if <1.8 {
				/*&& !(e instanceof net.minecraft.entity.mob.MobEntity && ((net.minecraft.entity.mob.MobEntity) e).method_5392());
				*///?} else {
				&& !e.hasCustomName();
				//?}
	}

	private static void clearFlags() {
		Snapshot s = snapshot;
		if (s == null) {
			return;
		}
		for (int i = 0; i < s.entityCount; i++) {
			((Cullable) s.entities[i]).swoop$setCulled(false);
		}
		for (BlockEntity be : s.blockEntities) {
			if (be != null) {
				((Cullable) be).swoop$setCulled(false);
			}
		}
	}

	private static synchronized void ensureWorker() {
		if (running) {
			return;
		}
		running = true;
		worker = new Thread(new Runnable() {
			@Override
			public void run() {
				Tracer tracer = new Tracer();
				while (running) {
					Snapshot s = snapshot;
					if (s != null) {
						tracer.pass(s, camX, camY, camZ);
					}
					try {
						Thread.sleep(s == null ? 50 : 4);
					} catch (InterruptedException e) {
						return;
					}
				}
			}
		}, "Swoop Culling");
		worker.setDaemon(true);
		worker.setPriority(Thread.NORM_PRIORITY - 1);
		worker.start();
	}

	//? if <1.8 {
	/*// opaque[blockId]: an opaque full cube, which hides what's behind it (1.7.10 has no block states).
	private static boolean[] buildOpacityTable() {
		boolean[] table = new boolean[4096];
		for (int id = 0; id < table.length; id++) {
			Block block = Block.getById(id);
			table[id] = block != null && block.isFullCube();
		}
		return table;
	}
	*///?} else if >=1.9 {
	/*// 1.9+ asks the block state itself (sections are palette-backed): no table.
	private static boolean[] buildOpacityTable() {
		return new boolean[0];
	}
	*///?} else {
	// opaque[stateId]: an opaque full cube, which hides what's behind it.
	private static boolean[] buildOpacityTable() {
		boolean[] table = new boolean[1 << 16];
		for (int id = 0; id < table.length; id++) {
			BlockState state = (BlockState) Block.BLOCK_STATES.fromId(id); // a raw list on 1.8 and 1.8.1
			table[id] = state != null && state.getBlock().isFullCube();
		}
		return table;
	}
	//?}

	private static final class Snapshot {
		final ClientWorld world;
		final Entity[] entities;
		final int entityCount;
		final BlockEntity[] blockEntities;

		Snapshot(ClientWorld world, Entity[] entities, int entityCount, BlockEntity[] blockEntities) {
			this.world = world;
			this.entities = entities;
			this.entityCount = entityCount;
			this.blockEntities = blockEntities;
		}
	}

	/**
	 * Runs on the worker thread only. Each pass copies the chunks around the camera into a small
	 * grid once (a few hundred lookups), then reads blocks straight from their sections: no hash
	 * lookups or allocation per ray step.
	 */
	private static final class Tracer {
		/** Chunks around the camera; MAX_DISTANCE (128 blocks) is 8 chunks, plus one for edges. */
		private static final int R = 9;
		private static final int SIDE = 2 * R + 1;
		private final Chunk[] grid = new Chunk[SIDE * SIDE];
		private int originX, originZ;

		void pass(Snapshot s, double cx, double cy, double cz) {
			originX = (floor(cx) >> 4) - R;
			originZ = (floor(cz) >> 4) - R;
			try {
				for (int i = 0; i < SIDE; i++) {
					for (int j = 0; j < SIDE; j++) {
						Chunk c = s.world.getChunk(originX + i, originZ + j);
						grid[i * SIDE + j] = c == null || c.isEmpty() ? null : c;
					}
				}
			} catch (RuntimeException e) {
				java.util.Arrays.fill(grid, null); // chunks loading under us: no occluders this pass
			}
			boolean[] op = opaque;
			try {
				// Inside a block (spectator, suffocating): rays would start blocked. Show everything.
				if (isOpaque(op, floor(cx), floor(cy), floor(cz))) {
					for (int i = 0; i < s.entityCount; i++) {
						((Cullable) s.entities[i]).swoop$setCulled(false);
					}
					for (BlockEntity be : s.blockEntities) {
						((Cullable) be).swoop$setCulled(false);
					}
					return;
				}
				for (int i = 0; i < s.entityCount; i++) {
					Entity e = s.entities[i];
					//? if <1.8 {
					/*Box b = e.boundingBox;
					*///?} else {
					Box b = e.getBoundingBox();
					//?}
					boolean hide = b != null && hiddenBox(op, cx, cy, cz, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ);
					((Cullable) e).swoop$setCulled(hide);
				}
				for (BlockEntity be : s.blockEntities) {
					//? if <1.8 {
					/*double x = be.x, y = be.y, z = be.z;
					*///?} else {
					BlockPos p = be.getPos();
					double x = p.getX(), y = p.getY(), z = p.getZ();
					//?}
					boolean hide = hiddenBox(op, cx, cy, cz, x + 0.05, y + 0.05, z + 0.05, x + 0.95, y + 0.95, z + 0.95);
					((Cullable) be).swoop$setCulled(hide);
				}
			} catch (RuntimeException e) {
				// The world changed under us (chunk loading); show everything this pass.
				for (int i = 0; i < s.entityCount; i++) {
					((Cullable) s.entities[i]).swoop$setCulled(false);
				}
				for (BlockEntity be : s.blockEntities) {
					((Cullable) be).swoop$setCulled(false);
				}
			} finally {
				java.util.Arrays.fill(grid, null); // don't keep chunks (or an old world) alive between passes
			}
		}

		/** True if every ray from the camera to the box's corners and centre is blocked. */
		private boolean hiddenBox(boolean[] op, double cx, double cy, double cz,
				double x0, double y0, double z0, double x1, double y1, double z1) {
			double mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2;
			double dx = mx - cx, dy = my - cy, dz = mz - cz;
			double d2 = dx * dx + dy * dy + dz * dz;
			if (d2 < MIN_DISTANCE_SQ || d2 > MAX_DISTANCE_SQ) {
				return false;
			}
			if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1 && cz >= z0 && cz <= z1) {
				return false;
			}
			if (clear(op, cx, cy, cz, mx, my, mz)) {
				return false;
			}
			for (int i = 0; i < 8; i++) {
				double tx = (i & 1) == 0 ? x0 : x1;
				double ty = (i & 2) == 0 ? y0 : y1;
				double tz = (i & 4) == 0 ? z0 : z1;
				if (clear(op, cx, cy, cz, tx, ty, tz)) {
					return false;
				}
			}
			return true;
		}

		/**
		 * Walks the voxels from the camera towards the target (Amanatides–Woo). True if no opaque
		 * block lies strictly between them (the target's own voxel doesn't count).
		 */
		private boolean clear(boolean[] op, double sx, double sy, double sz, double tx, double ty, double tz) {
			int x = floor(sx), y = floor(sy), z = floor(sz);
			int ex = floor(tx), ey = floor(ty), ez = floor(tz);
			double dx = tx - sx, dy = ty - sy, dz = tz - sz;
			int stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
			int stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
			int stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;
			double tDeltaX = stepX == 0 ? Double.MAX_VALUE : Math.abs(1 / dx);
			double tDeltaY = stepY == 0 ? Double.MAX_VALUE : Math.abs(1 / dy);
			double tDeltaZ = stepZ == 0 ? Double.MAX_VALUE : Math.abs(1 / dz);
			double tMaxX = stepX == 0 ? Double.MAX_VALUE : ((stepX > 0 ? (x + 1 - sx) : (sx - x)) * tDeltaX);
			double tMaxY = stepY == 0 ? Double.MAX_VALUE : ((stepY > 0 ? (y + 1 - sy) : (sy - y)) * tDeltaY);
			double tMaxZ = stepZ == 0 ? Double.MAX_VALUE : ((stepZ > 0 ? (z + 1 - sz) : (sz - z)) * tDeltaZ);
			// t runs from 0 (camera) to 1 (target); each step enters the next voxel at time `entry`.
			int guard = 1024;
			while (guard-- > 0) {
				double entry;
				if (tMaxX < tMaxY && tMaxX < tMaxZ) {
					entry = tMaxX;
					x += stepX;
					tMaxX += tDeltaX;
				} else if (tMaxY < tMaxZ) {
					entry = tMaxY;
					y += stepY;
					tMaxY += tDeltaY;
				} else {
					entry = tMaxZ;
					z += stepZ;
					tMaxZ += tDeltaZ;
				}
				if (entry >= 1.0 || (x == ex && y == ey && z == ez)) {
					return true; // reached the target without hitting anything
				}
				if (isOpaque(op, x, y, z)) {
					return false;
				}
			}
			return true;
		}

		private boolean isOpaque(boolean[] op, int x, int y, int z) {
			if (y < 0 || y > 255) {
				return false;
			}
			int gx = (x >> 4) - originX, gz = (z >> 4) - originZ;
			if (gx < 0 || gx >= SIDE || gz < 0 || gz >= SIDE) {
				return false;
			}
			Chunk chunk = grid[gx * SIDE + gz];
			if (chunk == null) {
				return false;
			}
			ChunkSection section = chunk.getBlockStorage()[y >> 4];
			if (section == null) {
				return false;
			}
			//? if >=1.9 {
			/*// An opaque full cube (1.8's Block#isFullCube) is BlockState#method_11734 from 1.9. The
			// section's palette can be resized by the client thread meanwhile; anything uncertain
			// isn't opaque.
			try {
				return section.getBlockState(x & 15, y & 15, z & 15).method_11734();
			} catch (RuntimeException e) {
				return false;
			}
			*///?} else if <1.8 {
			/*// Block ids straight from the section's arrays (its getBlock would look the block up by id).
			int i = (y & 15) << 8 | (z & 15) << 4 | (x & 15);
			int id = section.getBlocks()[i] & 255;
			net.minecraft.world.chunk.ChunkNibbleArray high = section.method_3944();
			if (high != null) {
				id |= high.get(x & 15, y & 15, z & 15) << 8;
			}
			return op[id];
			*///?} else {
			char[] states = section.getBlockStates();
			return op[states[(y & 15) << 8 | (z & 15) << 4 | (x & 15)]];
			//?}
		}

		private static int floor(double v) {
			int i = (int) v;
			return v < i ? i - 1 : i;
		}
	}

	private static int floor(double v) {
		int i = (int) v;
		return v < i ? i - 1 : i;
	}
}
