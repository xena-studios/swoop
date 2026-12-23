package com.swoopclient.mc.perf;

import net.minecraft.client.world.ClientWorld;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Direction;
import net.minecraft.world.chunk.Chunk;

import java.util.EnumSet;
import java.util.Set;

/**
 * perf.chunks: cheaper per-frame chunk bookkeeping.
 *
 * <ul>
 *   <li>The camera's own 16³ section is flood-filled every frame the camera turns, to find which
 *       faces it can see out of. The answer only changes when the camera moves to another block
 *       or a block changes, so it's kept for the rest of the tick (at most 50 ms).</li>
 *   <li>Drawing entities looks up the chunk column once per visible 16-block section (thousands
 *       of hash lookups a frame); here each column is looked up once per frame.</li>
 * </ul>
 */
public final class ChunkTweaks {
	private static int tick;

	// The camera section's open faces, for one camera block and one tick.
	private static ClientWorld facesWorld;
	private static long facesPos = Long.MIN_VALUE;
	private static int facesTick = -1;
	private static Set<Direction> faces;

	// Chunk columns looked up this frame: a small open-addressed table, reset by bumping the stamp.
	private static final int SIZE = 8192;
	private static final long[] keys = new long[SIZE];
	private static final Chunk[] chunks = new Chunk[SIZE];
	private static final int[] stamps = new int[SIZE];
	private static int stamp = 1;
	private static final int[] touched = new int[SIZE];
	private static int touchedCount;

	private ChunkTweaks() {
	}

	public static boolean on() {
		return Perf.on(Perf.chunks);
	}

	/** Every client tick. */
	public static void tick() {
		tick++;
	}

	public static Set<Direction> cachedFaces(ClientWorld world, BlockPos pos) {
		if (world == facesWorld && pos.asLong() == facesPos && tick == facesTick && faces != null) {
			return copy(faces);
		}
		return null;
	}

	public static void storeFaces(ClientWorld world, BlockPos pos, Set<Direction> result) {
		facesWorld = world;
		facesPos = pos.asLong();
		facesTick = tick;
		faces = copy(result);
	}

	private static Set<Direction> copy(Set<Direction> set) {
		//? if <1.8.2 {
		/*return new java.util.HashSet<Direction>(set); // 1.8's jar lost Direction's enum generics
		*///?} else {
		EnumSet<Direction> out = EnumSet.noneOf(Direction.class);
		out.addAll(set);
		return out;
		//?}
	}

	/** Start of entity drawing: forget last frame's columns (and don't keep their chunks alive). */
	public static void newFrame() {
		for (int i = 0; i < touchedCount; i++) {
			chunks[touched[i]] = null;
		}
		touchedCount = 0;
		if (++stamp == Integer.MAX_VALUE) {
			java.util.Arrays.fill(stamps, 0);
			stamp = 1;
		}
	}

	/** The chunk column holding pos, looked up at most once per frame. */
	public static Chunk column(ClientWorld world, BlockPos pos) {
		int cx = pos.getX() >> 4, cz = pos.getZ() >> 4;
		long key = ((long) cx << 32) ^ (cz & 0xFFFFFFFFL);
		int h = (int) (key ^ (key >>> 29) ^ (key >>> 47)) * 0x9E3779B1;
		int i = (h >>> 19) & (SIZE - 1);
		for (int probe = 0; probe < 64 && touchedCount < SIZE; probe++) {
			int slot = (i + probe) & (SIZE - 1);
			if (stamps[slot] != stamp) {
				Chunk c = world.getChunk(pos);
				stamps[slot] = stamp;
				keys[slot] = key;
				chunks[slot] = c;
				touched[touchedCount++] = slot;
				return c;
			}
			if (keys[slot] == key) {
				return chunks[slot];
			}
		}
		return world.getChunk(pos); // table crowded: fall back
	}
}
