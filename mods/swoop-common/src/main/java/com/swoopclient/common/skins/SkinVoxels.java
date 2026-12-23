package com.swoopclient.common.skins;

/**
 * Turns a skin's outer layer (hat, jacket, sleeves, trousers) into small cubes: every opaque
 * pixel of the layer becomes a voxel standing on the body, so the layer has real depth instead
 * of being a flat sheet floating above it.
 *
 * <p>Geometry is in model pixels, in the same space and box layout as Minecraft's player model
 * (Y points down, -Z is the front). Each face of the part's box gets one grid of voxels. Front and
 * back grids are stretched over the full outer width and height and side grids over the full
 * height, so the edges and corners close up without any two voxels overlapping.
 *
 * <p>Faces are culled where a voxel touches an opaque neighbour on the same grid, and the face
 * against the body is never emitted.
 */
public final class SkinVoxels {
	private SkinVoxels() {
	}

	/** The outer-layer parts of a 64×64 player skin: texture offset and the inner box. */
	public enum Part {
		HAT(32, 0, -4, -8, -4, 8, 8, 8, false),
		JACKET(16, 32, -4, 0, -2, 8, 12, 4, true),
		RIGHT_SLEEVE(40, 32, -3, -2, -2, 4, 12, 4, true),
		RIGHT_SLEEVE_SLIM(40, 32, -2, -2, -2, 3, 12, 4, true),
		LEFT_SLEEVE(48, 48, -1, -2, -2, 4, 12, 4, true),
		LEFT_SLEEVE_SLIM(48, 48, -1, -2, -2, 3, 12, 4, true),
		RIGHT_PANTS(0, 32, -2, 0, -2, 4, 12, 4, true),
		LEFT_PANTS(0, 48, -2, 0, -2, 4, 12, 4, true);

		final int u, v;
		final float x, y, z;
		final int w, h, d;
		/** Only exists on 64×64 skins (legacy 64×32 skins have the hat alone). */
		final boolean needsTallSkin;

		Part(int u, int v, float x, float y, float z, int w, int h, int d, boolean needsTallSkin) {
			this.u = u;
			this.v = v;
			this.x = x;
			this.y = y;
			this.z = z;
			this.w = w;
			this.h = h;
			this.d = d;
			this.needsTallSkin = needsTallSkin;
		}
	}

	/** A skin image as ARGB pixels, row by row. Any multiple of 64 wide (HD skins work). */
	public static final class Skin {
		final int width, height;
		final int[] argb;

		public Skin(int width, int height, int[] argb) {
			if (width <= 0 || height <= 0 || argb.length < width * height) {
				throw new IllegalArgumentException("bad skin size " + width + "x" + height);
			}
			this.width = width;
			this.height = height;
			this.argb = argb;
		}

		/** Legacy 64×32 skins: only the hat layer exists. */
		public boolean isTall() {
			return height * 2 > width;
		}

		/** Whether the 64-space texel (u, v) is opaque enough to become a voxel. */
		boolean opaque(int u, int v) {
			int scale = width / 64;
			int px = u * scale + scale / 2;
			int py = v * scale + scale / 2;
			if (u < 0 || v < 0 || px >= width || py >= height) {
				return false;
			}
			return (argb[py * width + px] >>> 24) >= 16;
		}

		/** True when no pixel of the image is opaque (a texture that hasn't finished loading). */
		public boolean isBlank() {
			for (int c : argb) {
				if ((c >>> 24) != 0) {
					return false;
				}
			}
			return true;
		}
	}

	/**
	 * Receives each quad: 4 corners (x,y,z ×4) counter-clockwise seen from outside, and the
	 * texture position (u,v ×4, in 64×64 skin pixels) at each corner.
	 */
	public interface Sink {
		void quad(float[] corners, float[] uvs, float nx, float ny, float nz);
	}

	// Face order and texture layout follow Minecraft's ModelBox: +X, -X, -Y (top), +Y (bottom), -Z (front), +Z (back).
	private static final int[][] FACE_AXIS = {{0, 1}, {0, -1}, {1, -1}, {1, 1}, {2, -1}, {2, 1}};

	/**
	 * Builds the voxels for one part.
	 *
	 * @param thickness how far voxels stand off the body, in model pixels
	 * @return the number of voxels emitted
	 */
	public static int build(Skin skin, Part part, float thickness, Sink sink) {
		if (part.needsTallSkin && !skin.isTall()) {
			return 0;
		}
		float t = thickness;
		int count = 0;
		for (int face = 0; face < 6; face++) {
			// The box this face's grid is laid over: stretched so edges and corners close up.
			float xa = part.x, xb = part.x + part.w;
			float ya = part.y, yb = part.y + part.h;
			float za = part.z, zb = part.z + part.d;
			int axis = FACE_AXIS[face][0];
			if (axis == 2) { // front and back cover the corners
				xa -= t;
				xb += t;
				ya -= t;
				yb += t;
			} else if (axis == 0) { // sides cover the top and bottom edges
				ya -= t;
				yb += t;
			}
			float[][] v = {
					{xa, ya, za}, {xb, ya, za}, {xb, yb, za}, {xa, yb, za},
					{xa, ya, zb}, {xb, ya, zb}, {xb, yb, zb}, {xa, yb, zb},
			};
			float[][] q;
			int u1, v1, u2, v2;
			int u = part.u, vv = part.v, w = part.w, h = part.h, d = part.d;
			switch (face) {
				case 0:
					q = new float[][] {v[5], v[1], v[2], v[6]};
					u1 = u + d + w; v1 = vv + d; u2 = u + d + w + d; v2 = vv + d + h;
					break;
				case 1:
					q = new float[][] {v[0], v[4], v[7], v[3]};
					u1 = u; v1 = vv + d; u2 = u + d; v2 = vv + d + h;
					break;
				case 2:
					q = new float[][] {v[5], v[4], v[0], v[1]};
					u1 = u + d; v1 = vv; u2 = u + d + w; v2 = vv + d;
					break;
				case 3:
					q = new float[][] {v[2], v[3], v[7], v[6]};
					u1 = u + d + w; v1 = vv + d; u2 = u + d + w + w; v2 = vv;
					break;
				case 4:
					q = new float[][] {v[1], v[0], v[3], v[2]};
					u1 = u + d; v1 = vv + d; u2 = u + d + w; v2 = vv + d + h;
					break;
				default:
					q = new float[][] {v[4], v[5], v[6], v[7]};
					u1 = u + d + w + d; v1 = vv + d; u2 = u + d + w + d + w; v2 = vv + d + h;
					break;
			}
			count += buildFace(skin, q, u1, v1, u2, v2, FACE_AXIS[face][0], FACE_AXIS[face][1], t, sink);
		}
		return count;
	}

	/**
	 * One grid. The quad's corners carry texture coordinates as Minecraft's TexturedQuad does:
	 * q[0] = (u2, v1), q[1] = (u1, v1), q[2] = (u1, v2), q[3] = (u2, v2).
	 *
	 * <p>Voxels next to each other in a row share faces: the outer faces of a run become one
	 * quad whose texture spans the run, and the faces along a run's top or bottom edge become
	 * one strip whose texture walks along the row. Each texel still lands on its own voxel.
	 */
	private static int buildFace(Skin skin, float[][] q, int u1, int v1, int u2, int v2,
			int normalAxis, int normalSign, float t, Sink sink) {
		int uMin = Math.min(u1, u2), uMax = Math.max(u1, u2);
		int vMin = Math.min(v1, v2), vMax = Math.max(v1, v2);
		int w = uMax - uMin, h = vMax - vMin;
		boolean[][] on = new boolean[h][w];
		int count = 0;
		for (int j = 0; j < h; j++) {
			for (int i = 0; i < w; i++) {
				on[j][i] = skin.opaque(uMin + i, vMin + j);
				if (on[j][i]) {
					count++;
				}
			}
		}
		if (count == 0) {
			return 0;
		}
		Grid g = new Grid(q, u1, v1, u2, v2, normalAxis, normalSign, t);
		for (int j = 0; j < h; j++) {
			int tv = vMin + j;
			int i = 0;
			while (i < w) {
				if (!on[j][i]) {
					i++;
					continue;
				}
				int a = i;
				while (i < w && on[j][i]) {
					i++;
				}
				int b = i; // run of texels [a, b)
				// The outer face of the whole run.
				g.face(uMin + a, uMin + b, tv, tv + 1, true, sink);
				// The two ends of the run.
				g.end(uMin + a, tv, true, sink);
				g.end(uMin + b - 1, tv, false, sink);
				// Along the row's edges: strips over the texels whose neighbour is empty.
				for (int side = -1; side <= 1; side += 2) {
					int nj = j + side;
					int k = a;
					while (k < b) {
						boolean open = nj < 0 || nj >= h || !on[nj][k];
						if (!open) {
							k++;
							continue;
						}
						int s0 = k;
						while (k < b && (nj < 0 || nj >= h || !on[nj][k])) {
							k++;
						}
						g.strip(uMin + s0, uMin + k, tv, side > 0, sink);
					}
				}
			}
		}
		return count;
	}

	/** Maps texture positions on one face grid to model space and emits its quads. */
	private static final class Grid {
		final float[][] q;
		final float u1, v1, du, dv;
		final int axis, sign;
		final float t;

		Grid(float[][] q, int u1, int v1, int u2, int v2, int axis, int sign, float t) {
			this.q = q;
			this.u1 = u1;
			this.v1 = v1;
			this.du = u2 - u1;
			this.dv = v2 - v1;
			this.axis = axis;
			this.sign = sign;
			this.t = t;
		}

		/** A point at texture (u, v), lifted off the body by {@code lift} (0 or t). */
		float[] at(float u, float v, float lift) {
			float[] p = new float[3];
			point(q, (u - u1) / du, (v - v1) / dv, p);
			p[axis] += sign * lift;
			return p;
		}

		/** The outer face over texels [ua, ub) × [va, vb). */
		void face(int ua, int ub, int va, int vb, boolean outer, Sink sink) {
			float lift = outer ? t : 0;
			float[][] c = {at(ua, va, lift), at(ub, va, lift), at(ub, vb, lift), at(ua, vb, lift)};
			float[][] uv = {{ua, va}, {ub, va}, {ub, vb}, {ua, vb}};
			float[] n = new float[3];
			n[axis] = sign;
			emit(c, uv, n, sink);
		}

		/** The side at one end of a run: the start's (u side) or the end's (u + 1 side). */
		void end(int tu, int tv, boolean start, Sink sink) {
			float u = start ? tu : tu + 1;
			float[][] c = {at(u, tv, 0), at(u, tv + 1, 0), at(u, tv + 1, t), at(u, tv, t)};
			float cu = tu + 0.5f, cv = tv + 0.5f; // the whole side shows the voxel's texel
			float[][] uv = {{cu, cv}, {cu, cv}, {cu, cv}, {cu, cv}};
			emit(c, uv, outward(c, at(tu + 0.5f, tv + 0.5f, t / 2)), sink);
		}

		/** The strip along a row's top (v) or bottom (v + 1) edge over texels [ua, ub). */
		void strip(int ua, int ub, int tv, boolean bottom, Sink sink) {
			float v = bottom ? tv + 1 : tv;
			float[][] c = {at(ua, v, 0), at(ub, v, 0), at(ub, v, t), at(ua, v, t)};
			float cv = tv + 0.5f; // walks along the row's texels, centred in the row
			float[][] uv = {{ua, cv}, {ub, cv}, {ub, cv}, {ua, cv}};
			emit(c, uv, outward(c, at((ua + ub) / 2f, tv + 0.5f, t / 2)), sink);
		}

		/** The axis-aligned normal of a side quad, pointing away from the voxel's centre. */
		private static float[] outward(float[][] c, float[] centre) {
			float[] mid = new float[3];
			for (float[] p : c) {
				for (int k = 0; k < 3; k++) {
					mid[k] += p[k] / 4;
				}
			}
			int best = 0;
			float bestMag = -1;
			for (int k = 0; k < 3; k++) {
				float m = Math.abs(mid[k] - centre[k]);
				if (m > bestMag) {
					bestMag = m;
					best = k;
				}
			}
			float[] n = new float[3];
			n[best] = mid[best] > centre[best] ? 1 : -1;
			return n;
		}

		/** Emits the quad wound counter-clockwise around n. */
		private static void emit(float[][] c, float[][] uv, float[] n, Sink sink) {
			float[] e1 = {c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]};
			float[] e2 = {c[2][0] - c[1][0], c[2][1] - c[1][1], c[2][2] - c[1][2]};
			float dot = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0]
					+ (e1[2] * e2[0] - e1[0] * e2[2]) * n[1]
					+ (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
			int[] order = dot >= 0 ? new int[] {0, 1, 2, 3} : new int[] {3, 2, 1, 0};
			float[] corners = new float[12];
			float[] uvs = new float[8];
			for (int i = 0; i < 4; i++) {
				System.arraycopy(c[order[i]], 0, corners, i * 3, 3);
				uvs[i * 2] = uv[order[i]][0];
				uvs[i * 2 + 1] = uv[order[i]][1];
			}
			sink.quad(corners, uvs, n[0], n[1], n[2]);
		}
	}

	/** Point on the quad for texture parameters s (along u) and r (along v). */
	private static void point(float[][] q, float s, float r, float[] out) {
		for (int k = 0; k < 3; k++) {
			out[k] = q[1][k] + s * (q[0][k] - q[1][k]) + r * (q[2][k] - q[1][k]);
		}
	}
}
