package com.swoopclient.mc.perf;

import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.world.level.Level;

import java.util.EnumSet;
import java.util.Set;

/**
 * perf.chunks: cheaper per-frame chunk bookkeeping. Every frame the camera turns or moves, 1.14
 * and 1.15 redo the visibility search from scratch:
 * <ul>
 *   <li>It starts by flood-filling the camera's own 16³ section (4,096 block reads and a fresh
 *   {@code VisGraph}) to find which faces it can see out of. The answer only changes when the
 *   camera moves to another block or a block changes, so it's kept for the rest of the tick (at
 *   most 50 ms), as on 1.8.9.</li>
 *   <li>For every section it reaches it checks that the four neighbouring chunk columns are loaded
 *   (four chunk lookups, each time the section is reached from a side). That's kept per section
 *   for the rest of the tick ({@code RenderChunkNeighboursMixin}).</li>
 *   <li>1.17 only: for every section it reaches it finds the six neighbouring sections by position.
 *   Each section remembers them instead until the view area moves a section
 *   ({@code LevelRendererNeighboursMixin}).</li>
 * </ul>
 * 1.17 has no camera-section flood fill (its search starts from the camera section directly).
 */
public final class ChunkTweaks {
	private static int tick;

	// The camera section's open faces, for one camera block and one tick.
	private static Level facesLevel;
	private static long facesPos = Long.MIN_VALUE;
	private static int facesTick = -1;
	private static Set<Direction> faces;

	private ChunkTweaks() {
	}

	public static boolean on() {
		return Perf.on(Perf.chunks);
	}

	/** Every client tick. */
	public static void tick() {
		tick++;
		if (tick < 0) {
			tick = 0; // -1 means "never" in the per-section caches
		}
	}

	/** The current client tick, for answers kept until the next one. */
	public static int tickStamp() {
		return tick;
	}

	/** A copy: the caller removes from the set it gets. */
	public static Set<Direction> cachedFaces(Level level, BlockPos pos) {
		if (level == facesLevel && pos.asLong() == facesPos && tick == facesTick && faces != null) {
			return copy(faces);
		}
		return null;
	}

	public static void storeFaces(Level level, BlockPos pos, Set<Direction> result) {
		facesLevel = level;
		facesPos = pos.asLong();
		facesTick = tick;
		faces = copy(result);
	}

	/** Implemented on the render section by a mixin (1.17): its six neighbours, as the search found them. */
	public interface Neighbours {
		Object[] swoop$neighbours();

		int swoop$neighboursEpoch();

		void swoop$setNeighboursEpoch(int epoch);
	}

	/** A neighbour not looked up yet (null is a real answer: no section there). */
	public static final Object UNKNOWN = new Object();
	/** Bumped whenever the view area moves a section: every remembered neighbour is forgotten. */
	private static int epoch;

	public static void sectionMoved() {
		epoch++;
	}

	/** The remembered neighbour on {@code side} (a Direction ordinal), or {@link #UNKNOWN}. */
	public static Object neighbour(Neighbours n, int side) {
		Object[] near = n.swoop$neighbours();
		if (n.swoop$neighboursEpoch() != epoch) {
			java.util.Arrays.fill(near, UNKNOWN);
			n.swoop$setNeighboursEpoch(epoch);
			return UNKNOWN;
		}
		return near[side];
	}

	public static void remember(Neighbours n, int side, Object neighbour) {
		n.swoop$neighbours()[side] = neighbour;
	}

	/** Forget the cached faces (and the level they belong to), e.g. on leaving a world. */
	public static void clear() {
		facesLevel = null;
		faces = null;
	}

	private static Set<Direction> copy(Set<Direction> set) {
		EnumSet<Direction> out = EnumSet.noneOf(Direction.class);
		out.addAll(set);
		return out;
	}
}
