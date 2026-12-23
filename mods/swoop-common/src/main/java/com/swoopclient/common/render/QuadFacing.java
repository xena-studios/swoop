package com.swoopclient.common.render;

/**
 * Which way a quad faces, for grouping terrain quads so groups that face away from the camera
 * can be skipped (they'd be culled as back faces anyway). Minecraft-free so it can be tested.
 */
public final class QuadFacing {
	/** Groups: -y, +y, -z, +z, -x, +x, and {@link #ANY} for quads that don't face along an axis. */
	public static final int DOWN = 0, UP = 1, NORTH = 2, SOUTH = 3, WEST = 4, EAST = 5, ANY = 6;
	public static final int GROUPS = 7;

	private QuadFacing() {
	}

	/**
	 * The group of a quad given its four vertices ({@code x0,y0,z0, … x3,y3,z3}). Front faces wind
	 * counter-clockwise, so the normal of the first three vertices points out of the front. Quads
	 * that aren't planar, are degenerate, or face diagonally are {@link #ANY}.
	 */
	public static int of(float[] v) {
		float ax = v[3] - v[0], ay = v[4] - v[1], az = v[5] - v[2];
		float bx = v[6] - v[0], by = v[7] - v[1], bz = v[8] - v[2];
		float nx = ay * bz - az * by;
		float ny = az * bx - ax * bz;
		float nz = ax * by - ay * bx;
		float len = (float) Math.sqrt(nx * nx + ny * ny + nz * nz);
		if (len < 1e-6f) {
			return ANY;
		}
		nx /= len;
		ny /= len;
		nz /= len;
		float off = (v[9] - v[0]) * nx + (v[10] - v[1]) * ny + (v[11] - v[2]) * nz;
		if (Math.abs(off) > 1e-4f) {
			return ANY;
		}
		final float a = 0.99999f;
		if (ny <= -a) {
			return DOWN;
		}
		if (ny >= a) {
			return UP;
		}
		if (nz <= -a) {
			return NORTH;
		}
		if (nz >= a) {
			return SOUTH;
		}
		if (nx <= -a) {
			return WEST;
		}
		if (nx >= a) {
			return EAST;
		}
		return ANY;
	}

	/** The coordinate axis (0 x, 1 y, 2 z) a group's quads lie across. */
	public static int axis(int group) {
		return group < 2 ? 1 : group < 4 ? 2 : 0;
	}

	/** Whether the plane bound kept for a group is a maximum (negative-facing groups) or a minimum. */
	public static boolean keepsMax(int group) {
		return (group & 1) == 0;
	}

	/**
	 * Whether any quad of an axis group can face a camera at ({@code cx, cy, cz}): the camera must
	 * be on the front side of the group's furthest plane ({@code plane}, from {@link #keepsMax}),
	 * with {@code eps} of slack. {@link #ANY} is always visible.
	 */
	public static boolean visible(int group, float plane, float cx, float cy, float cz, float eps) {
		switch (group) {
			case DOWN: return cy <= plane + eps;
			case UP: return cy >= plane - eps;
			case NORTH: return cz <= plane + eps;
			case SOUTH: return cz >= plane - eps;
			case WEST: return cx <= plane + eps;
			case EAST: return cx >= plane - eps;
			default: return true;
		}
	}
}
