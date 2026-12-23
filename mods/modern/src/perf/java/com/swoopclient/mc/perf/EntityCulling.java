package com.swoopclient.mc.perf;

import net.minecraft.client.Minecraft;
import net.minecraft.core.BlockPos;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.block.entity.BannerBlockEntity;
import net.minecraft.world.level.block.entity.BeaconBlockEntity;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.StructureBlockEntity;
import net.minecraft.world.level.block.entity.TheEndGatewayBlockEntity;
import net.minecraft.world.level.block.piston.PistonMovingBlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.LevelChunk;
import net.minecraft.world.level.chunk.LevelChunkSection;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
//? if >=1.20.5 {
import net.minecraft.world.level.chunk.status.ChunkStatus;
//?} else {
/*import net.minecraft.world.level.chunk.ChunkStatus;
*///?}
//? if <26.2 {
/*import net.minecraft.world.level.block.entity.BedBlockEntity;
*///?}
//? if <1.21.2 {
/*import net.minecraft.world.level.EmptyBlockGetter;
*///?}
//? if >=1.15 {
import net.minecraft.client.multiplayer.ClientLevel;
//?} else {
/*import net.minecraft.client.multiplayer.MultiPlayerLevel;
*///?}

import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;

/**
 * perf.entityculling: skip drawing mobs and block entities (chests, signs, beds, banners, ...) that
 * walls hide. Vanilla only culls whole 16-block chunk sections, so everything inside a house you're
 * looking at is still drawn (and from 1.15 every chest's and mob's model is built on the CPU each
 * frame). Here a background thread casts rays from the camera to each target's box through the
 * block grid; a target is hidden only when every ray hits an opaque full block first. Anything
 * uncertain (unloaded chunks, camera inside a block, errors, targets very close or far away) stays
 * visible. Same method as the 1.8.9 module (mods/swoop-1.8.9, perf.EntityCulling).
 *
 * <p>Never culled: players (their name tags show through walls in vanilla), named mobs, glowing
 * entities (their outline shows through walls), what the camera rides or carries, and entities
 * that ignore the frustum (ender dragon parts and the like).
 */
public final class EntityCulling {
	/** Implemented on Entity and BlockEntity by mixins. */
	public interface Cullable {
		boolean swoop$isCulled();

		void swoop$setCulled(boolean culled);
	}

	//? if >=1.15 {
	private static final Class<ClientLevel> LEVEL = ClientLevel.class;
	//?} else {
	/*private static final Class<MultiPlayerLevel> LEVEL = MultiPlayerLevel.class;
	*///?}

	private static final double MIN_DISTANCE_SQ = 3 * 3;
	private static final double MAX_DISTANCE_SQ = 128 * 128;
	/** Chunks around the camera; MAX_DISTANCE (128 blocks) is 8 chunks, plus one for edges. */
	private static final int R = 9;

	private static volatile Snapshot snapshot;
	private static volatile double camX, camY, camZ;
	private static volatile boolean running;
	private static Thread worker;
	private static boolean wasOn;
	private static final List<Entity> entityScratch = new ArrayList<Entity>();
	private static final List<BlockEntity> blockEntityScratch = new ArrayList<BlockEntity>();

	private EntityCulling() {
	}

	/** Whether this entity should be skipped this frame. */
	public static boolean hidden(Entity entity) {
		return Perf.on(Perf.entityCulling) && ((Cullable) entity).swoop$isCulled();
	}

	public static boolean hidden(BlockEntity blockEntity) {
		return Perf.on(Perf.entityCulling) && ((Cullable) blockEntity).swoop$isCulled();
	}

	/** Every frame: where the camera was last drawn from (eye position, third person included). */
	public static void frame(Minecraft client) {
		if (client.gameRenderer == null || client.level == null) {
			return;
		}
		Vec3 p = PerfMc.cameraPosition(client);
		camX = p.x;
		camY = p.y;
		camZ = p.z;
	}

	/** Every client tick: hand the worker this tick's entities and block entities. */
	public static void tick(Minecraft client) {
		boolean on = Perf.on(Perf.entityCulling);
		if (!on || client.level == null || !LEVEL.isInstance(client.level)) {
			if (wasOn) {
				clearFlags();
			}
			wasOn = false;
			snapshot = null;
			//? if >=1.17 {
			forgetBlockEntities();
			//?}
			return;
		}
		wasOn = true;
		Entity cam = client.getCameraEntity();
		entityScratch.clear();
		for (Entity e : LEVEL.cast(client.level).entitiesForRendering()) {
			if (cullable(client, e, cam)) {
				entityScratch.add(e);
			} else if (((Cullable) e).swoop$isCulled()) {
				((Cullable) e).swoop$setCulled(false);
			}
		}
		Entity[] es = entityScratch.toArray(new Entity[0]);
		entityScratch.clear();
		//? if >=1.17 {
		BlockEntity[] bs = blockEntities(client);
		//?} else {
		/*List<BlockEntity> bes = client.level.blockEntityList;
		BlockEntity[] bs = bes.toArray(new BlockEntity[0]);
		*///?}
		snapshot = new Snapshot(client.level, es, bs);
		ensureWorker();
	}

	//? if >=1.17 {
	// (Line comments only in this block: on older nodes Stonecutter wraps it in one block comment.)
	// Chunk rows (of 2R+1 columns) rescanned per tick: a full pass every 4 ticks.
	private static final int ROWS_PER_TICK = (2 * R + 1 + 3) / 4;
	// The block entities of each row of chunks around rowsX, rowsZ.
	private static final BlockEntity[][] rows = new BlockEntity[2 * R + 1][];
	private static final BlockEntity[] NONE = new BlockEntity[0];
	private static Object rowsLevel;
	private static int rowsX, rowsZ, nextRow;

	// Block entities live in their chunks from 1.17: the ones within reach of the rays. Walking all
	// (2R+1)^2 chunks every tick was half of this module's client-thread time, all of it on the
	// frames that run a tick (the slowest ones once the game is CPU-bound). So each tick rescans a
	// quarter of the rows and keeps the rest; all of them when the camera enters another chunk or
	// the world changes. A block entity placed meanwhile waits up to 4 ticks to be traced (until
	// then it's drawn, as without culling); one removed is traced for up to 4 ticks more, harmlessly.
	private static BlockEntity[] blockEntities(Minecraft client) {
		int ccx = floor(camX) >> 4, ccz = floor(camZ) >> 4;
		int side = 2 * R + 1, count = ROWS_PER_TICK;
		if (rowsLevel != client.level || ccx != rowsX || ccz != rowsZ) {
			rowsLevel = client.level;
			rowsX = ccx;
			rowsZ = ccz;
			nextRow = 0;
			count = side;
		}
		for (int n = 0; n < count; n++) {
			int i = nextRow;
			nextRow = (nextRow + 1) % side;
			for (int j = 0; j < side; j++) {
				LevelChunk c = (LevelChunk) client.level.getChunkSource().getChunk(ccx + i - R, ccz + j - R, ChunkStatus.FULL, false);
				if (c != null && !c.isEmpty()) {
					blockEntityScratch.addAll(c.getBlockEntities().values());
				}
			}
			rows[i] = blockEntityScratch.isEmpty() ? NONE : blockEntityScratch.toArray(new BlockEntity[0]);
			blockEntityScratch.clear();
		}
		int total = 0;
		for (BlockEntity[] row : rows) {
			total += row.length;
		}
		BlockEntity[] out = new BlockEntity[total];
		int k = 0;
		for (BlockEntity[] row : rows) {
			System.arraycopy(row, 0, out, k, row.length);
			k += row.length;
		}
		return out;
	}

	private static void forgetBlockEntities() {
		java.util.Arrays.fill(rows, NONE);
		rowsLevel = null;
	}

	static {
		java.util.Arrays.fill(rows, NONE);
	}
	//?}

	private static boolean cullable(Minecraft client, Entity e, Entity cam) {
		return !(e instanceof Player)
				&& e != cam
				&& (cam == null || (cam.getVehicle() != e && e.getVehicle() != cam))
				&& PerfMc.affectedByCulling(client, e)
				&& !PerfMc.glowing(e)
				&& !e.hasCustomName();
	}

	private static void clearFlags() {
		Snapshot s = snapshot;
		if (s == null) {
			return;
		}
		for (Entity e : s.entities) {
			((Cullable) e).swoop$setCulled(false);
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
				Snapshot last = null;
				double lx = 0, ly = 0, lz = 0;
				while (running) {
					Snapshot s = snapshot;
					double x = camX, y = camY, z = camZ;
					// Whether something is hidden depends on where the camera is, not where it
					// looks: a pass is needed only for a new tick's entities or a moved camera.
					boolean work = s != null && (s != last || x != lx || y != ly || z != lz);
					if (work) {
						tracer.pass(s, x, y, z);
						last = s;
						lx = x;
						ly = y;
						lz = z;
					}
					try {
						Thread.sleep(s == null ? 50 : work ? 4 : 2);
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

	private static final class Snapshot {
		final net.minecraft.world.level.Level world;
		final Entity[] entities;
		final BlockEntity[] blockEntities;

		Snapshot(net.minecraft.world.level.Level world, Entity[] entities, BlockEntity[] blockEntities) {
			this.world = world;
			this.entities = entities;
			this.blockEntities = blockEntities;
		}
	}

	/**
	 * Runs on the worker thread only. Each pass copies the chunks around the camera into a small
	 * grid once (a few hundred lookups), then reads blocks straight from their sections: no hash
	 * lookups per ray step. Whether a block state hides what's behind it (an opaque full cube) is
	 * the game's own cached answer, remembered per state here.
	 */
	private static final class Tracer {
		private static final int SIDE = 2 * R + 1;
		/** Block entities that draw within 64 blocks (the game's default for them). */
		private static final double BLOCK_ENTITY_VIEW_SQ = 64 * 64;
		private final LevelChunkSection[][] grid = new LevelChunkSection[SIDE * SIDE][];
		private final Map<BlockState, Boolean> opaque = new IdentityHashMap<BlockState, Boolean>();
		private BlockState lastState;
		private boolean lastOpaque;
		private int originX, originZ;
		/** The world's lowest section (0 before 1.17, -4 in an overworld from 1.18). */
		private int minSection;

		void pass(Snapshot s, double cx, double cy, double cz) {
			originX = (floor(cx) >> 4) - R;
			originZ = (floor(cz) >> 4) - R;
			minSection = PerfMc.minSection(s.world);
			try {
				for (int i = 0; i < SIDE; i++) {
					for (int j = 0; j < SIDE; j++) {
						LevelChunk c = (LevelChunk) s.world.getChunkSource().getChunk(originX + i, originZ + j, ChunkStatus.FULL, false);
						grid[i * SIDE + j] = c == null || c.isEmpty() ? null : c.getSections();
					}
				}
			} catch (RuntimeException e) {
				java.util.Arrays.fill(grid, null); // chunks loading under us: no occluders this pass
			}
			try {
				// Inside a block (spectator, suffocating): rays would start blocked. Show everything.
				if (isOpaque(floor(cx), floor(cy), floor(cz))) {
					show(s);
					return;
				}
				// What the game won't draw at this distance anyway isn't traced, just marked visible.
				for (Entity e : s.entities) {
					AABB b = e.getBoundingBox();
					if (b == null) {
						continue;
					}
					double dx = (b.minX + b.maxX) / 2 - cx, dy = (b.minY + b.maxY) / 2 - cy, dz = (b.minZ + b.maxZ) / 2 - cz;
					if (!e.shouldRenderAtSqrDistance(dx * dx + dy * dy + dz * dz)) {
						((Cullable) e).swoop$setCulled(false);
						continue;
					}
					((Cullable) e).swoop$setCulled(hiddenBox(cx, cy, cz, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ));
				}
				for (BlockEntity be : s.blockEntities) {
					BlockPos p = be.getBlockPos();
					double dx = p.getX() + 0.5 - cx, dy = p.getY() + 0.5 - cy, dz = p.getZ() + 0.5 - cz;
					//? if >=1.17 {
					double view = BLOCK_ENTITY_VIEW_SQ;
					//?} else {
					/*double view = be.getViewDistance();
					*///?}
					if (dx * dx + dy * dy + dz * dz >= view) {
						((Cullable) be).swoop$setCulled(false);
						continue;
					}
					((Cullable) be).swoop$setCulled(hidden(be, cx, cy, cz));
				}
			} catch (RuntimeException e) {
				// The world changed under us (chunk loading); show everything this pass.
				show(s);
			} finally {
				java.util.Arrays.fill(grid, null); // don't keep chunks (or an old world) alive between passes
			}
		}

		/**
		 * The box a block entity draws in. Most stay inside their block (shrunk a little, as on
		 * 1.8.9, so a chest against a wall isn't seen "through" the wall's voxel); banners reach a
		 * block up and down, beds into the next block. Beacon beams, end gateways, structure block
		 * and test instance outlines and moving pistons draw far outside their block and are never
		 * culled.
		 */
		private boolean hidden(BlockEntity be, double cx, double cy, double cz) {
			if (be instanceof BeaconBlockEntity || be instanceof TheEndGatewayBlockEntity || be instanceof StructureBlockEntity
					|| be instanceof PistonMovingBlockEntity) {
				return false;
			}
			//? if >=1.21.5 {
			if (be instanceof net.minecraft.world.level.block.entity.TestInstanceBlockEntity) {
				return false;
			}
			//?}
			BlockPos p = be.getBlockPos();
			double x = p.getX(), y = p.getY(), z = p.getZ();
			if (be instanceof BannerBlockEntity) {
				return hiddenBox(cx, cy, cz, x + 0.05, y - 0.95, z + 0.05, x + 0.95, y + 1.95, z + 0.95);
			}
			//? if <26.2 {
			/*if (be instanceof BedBlockEntity) {
				return hiddenBox(cx, cy, cz, x - 0.95, y + 0.05, z - 0.95, x + 1.95, y + 0.95, z + 1.95);
			}
			*///?}
			return hiddenBox(cx, cy, cz, x + 0.05, y + 0.05, z + 0.05, x + 0.95, y + 0.95, z + 0.95);
		}

		private void show(Snapshot s) {
			for (Entity e : s.entities) {
				((Cullable) e).swoop$setCulled(false);
			}
			for (BlockEntity be : s.blockEntities) {
				((Cullable) be).swoop$setCulled(false);
			}
		}

		/** True if every ray from the camera to the box's corners and centre is blocked. */
		private boolean hiddenBox(double cx, double cy, double cz,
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
			if (clear(cx, cy, cz, mx, my, mz)) {
				return false;
			}
			for (int i = 0; i < 8; i++) {
				double tx = (i & 1) == 0 ? x0 : x1;
				double ty = (i & 2) == 0 ? y0 : y1;
				double tz = (i & 4) == 0 ? z0 : z1;
				if (clear(cx, cy, cz, tx, ty, tz)) {
					return false;
				}
			}
			return true;
		}

		/**
		 * Walks the voxels from the camera towards the target (Amanatides–Woo). True if no opaque
		 * block lies strictly between them (the target's own voxel doesn't count).
		 */
		private boolean clear(double sx, double sy, double sz, double tx, double ty, double tz) {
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
				if (isOpaque(x, y, z)) {
					return false;
				}
			}
			return true;
		}

		private boolean isOpaque(int x, int y, int z) {
			int gx = (x >> 4) - originX, gz = (z >> 4) - originZ;
			if (gx < 0 || gx >= SIDE || gz < 0 || gz >= SIDE) {
				return false;
			}
			LevelChunkSection[] sections = grid[gx * SIDE + gz];
			if (sections == null) {
				return false;
			}
			int index = (y >> 4) - minSection;
			if (index < 0 || index >= sections.length) {
				return false;
			}
			LevelChunkSection section = sections[index];
			//? if >=1.18 {
			if (section == null || section.hasOnlyAir()) {
				return false;
			}
			//?} else {
			/*if (LevelChunkSection.isEmpty(section)) {
				return false;
			}
			*///?}
			BlockState state = section.getBlockState(x & 15, y & 15, z & 15);
			if (state == lastState) {
				return lastOpaque;
			}
			Boolean known = opaque.get(state);
			if (known == null) {
				//? if >=1.21.2 {
				known = state.isSolidRender();
				//?} else {
				/*known = state.isSolidRender(EmptyBlockGetter.INSTANCE, BlockPos.ZERO);
				*///?}
				opaque.put(state, known);
			}
			lastState = state;
			lastOpaque = known;
			return known;
		}
	}

	private static int floor(double v) {
		int i = (int) v;
		return v < i ? i - 1 : i;
	}
}
