package com.swoopclient.common.cosmetics;

import java.util.ArrayList;
import java.util.List;

/**
 * The wing model, built once per texture: a flat textured slab with thickness, like an item,
 * cut out along the art's own edges.
 *
 * <p>The wing texture is 2:1 (64x32): the left wing's outside at (0,0), h x h, its inside at
 * (h,0) (docs/cosmetics.md). The outside is drawn as seen from behind the player, so its root
 * (the edge at the spine) is its right-hand column and the tip its left; the inside is seen from
 * the front, so its root is its left-hand column. The right wing is the left one mirrored.
 *
 * <p>Output is the left wing in wing space, in model pixels: x along the span (0 at the root,
 * {@code size} at the tip, toward the player's left), y down (0 at the top), z backwards (the
 * outside face at +thickness/2). Each quad is 23 floats: 4 corners of (x, y, z, u, v) with u and v
 * as fractions of the texture, then the normal (nx, ny, nz).
 */
public final class WingMesh {
	public static final int FLOATS_PER_QUAD = 23;
	/** The wing's span and height, and its thickness, in model pixels (the body is 8 x 12 x 4). */
	public static final float SIZE = 16f;
	public static final float THICKNESS = 0.75f;
	/**
	 * Where the hinge sits, in the body's own space (model pixels; y down, z backwards): just off
	 * the spine, below the shoulders, on the back. The wing hangs from the hinge at {@link #HINGE_Y}
	 * of its own height.
	 */
	public static final float ROOT_X = 0.5f;
	public static final float ROOT_Y = 3f;
	public static final float ROOT_Z = 2.2f;
	public static final float HINGE_Y = 5f;
	/** Texels at or above this alpha are drawn (Minecraft's cutout keeps alpha over 0.1). */
	static final int SOLID_ALPHA = 26;

	private WingMesh() {
	}

	/**
	 * @param width     texture width (2h)
	 * @param height    texture height (h)
	 * @param argb      the texture's pixels, row by row
	 * @param size      the wing's size in model pixels (span and height)
	 * @param thickness the slab's thickness in model pixels
	 */
	public static float[] build(int width, int height, int[] argb, float size, float thickness) {
		int h = height;
		if (width != h * 2 || argb.length < width * height) {
			throw new IllegalArgumentException("wing texture must be 2:1, got " + width + "x" + height);
		}
		float k = size / h; // model pixels per texel
		float zo = thickness / 2f;
		float fw = width;
		float fh = h;
		List<float[]> quads = new ArrayList<float[]>();
		// Outside face (+z, seen from behind): span x maps to u = h - x/k.
		quads.add(quad(new float[] {0, 0, zo, 0, size, zo, size, size, zo, size, 0, zo},
				new float[] {h / fw, 0, h / fw, 1, 0, 1, 0, 0}, 0, 0, 1));
		// Inside face (-z, seen from the front): u = h + x/k.
		quads.add(quad(new float[] {size, 0, -zo, size, size, -zo, 0, size, -zo, 0, 0, -zo},
				new float[] {1, 0, 1, 1, h / fw, 1, h / fw, 0}, 0, 0, -1));

		// The edges, from the outside's cut-out shape, in runs. Column s counts texels from the root.
		boolean[][] solid = new boolean[h][h]; // [row][s]
		for (int y = 0; y < h; y++) {
			for (int s = 0; s < h; s++) {
				int px = h - 1 - s;
				solid[y][s] = (argb[y * width + px] >>> 24) >= SOLID_ALPHA;
			}
		}
		// Faces across the span (normal -x at a texel's root side, +x at its tip side).
		for (int dir = -1; dir <= 1; dir += 2) {
			for (int s = 0; s < h; s++) {
				int y = 0;
				while (y < h) {
					if (!edge(solid, s, y, dir, 0, h)) {
						y++;
						continue;
					}
					int y0 = y;
					while (y < h && edge(solid, s, y, dir, 0, h)) {
						y++;
					}
					float x = (dir < 0 ? s : s + 1) * k;
					float u = (h - 1 - s + 0.5f) / fw;
					float ya = y0 * k;
					float yb = y * k;
					float va = y0 / fh;
					float vb = y / fh;
					if (dir > 0) {
						quads.add(quad(new float[] {x, ya, -zo, x, yb, -zo, x, yb, zo, x, ya, zo},
								new float[] {u, va, u, vb, u, vb, u, va}, 1, 0, 0));
					} else {
						quads.add(quad(new float[] {x, ya, zo, x, yb, zo, x, yb, -zo, x, ya, -zo},
								new float[] {u, va, u, vb, u, vb, u, va}, -1, 0, 0));
					}
				}
			}
		}
		// Faces across the height (normal -y on a texel's top, +y on its bottom).
		for (int dir = -1; dir <= 1; dir += 2) {
			for (int y = 0; y < h; y++) {
				int s = 0;
				while (s < h) {
					if (!edge(solid, s, y, 0, dir, h)) {
						s++;
						continue;
					}
					int s0 = s;
					while (s < h && edge(solid, s, y, 0, dir, h)) {
						s++;
					}
					float yy = (dir < 0 ? y : y + 1) * k;
					float v = (y + 0.5f) / fh;
					float xa = s0 * k;
					float xb = s * k;
					float ua = (h - s0) / fw;
					float ub = (h - s) / fw;
					if (dir > 0) {
						quads.add(quad(new float[] {xa, yy, zo, xb, yy, zo, xb, yy, -zo, xa, yy, -zo},
								new float[] {ua, v, ub, v, ub, v, ua, v}, 0, 1, 0));
					} else {
						quads.add(quad(new float[] {xa, yy, -zo, xb, yy, -zo, xb, yy, zo, xa, yy, zo},
								new float[] {ua, v, ub, v, ub, v, ua, v}, 0, -1, 0));
					}
				}
			}
		}
		float[] out = new float[quads.size() * FLOATS_PER_QUAD];
		for (int i = 0; i < quads.size(); i++) {
			System.arraycopy(quads.get(i), 0, out, i * FLOATS_PER_QUAD, FLOATS_PER_QUAD);
		}
		return out;
	}

	/** Texel (s, y) is solid and its neighbour (s+ds, y+dy) isn't (outside the wing counts as empty). */
	private static boolean edge(boolean[][] solid, int s, int y, int ds, int dy, int h) {
		if (!solid[y][s]) {
			return false;
		}
		int ns = s + ds;
		int ny = y + dy;
		return ns < 0 || ny < 0 || ns >= h || ny >= h || !solid[ny][ns];
	}

	/**
	 * One quad, its corners put in counter-clockwise order as seen from the side its normal points
	 * to, so render types that cull back faces keep the right face of each pair.
	 */
	private static float[] quad(float[] corners, float[] uv, float nx, float ny, float nz) {
		float ax = corners[3] - corners[0], ay = corners[4] - corners[1], az = corners[5] - corners[2];
		float bx = corners[6] - corners[0], by = corners[7] - corners[1], bz = corners[8] - corners[2];
		float dot = (ay * bz - az * by) * nx + (az * bx - ax * bz) * ny + (ax * by - ay * bx) * nz;
		float[] q = new float[FLOATS_PER_QUAD];
		for (int i = 0; i < 4; i++) {
			int from = dot < 0 ? 3 - i : i;
			q[i * 5] = corners[from * 3];
			q[i * 5 + 1] = corners[from * 3 + 1];
			q[i * 5 + 2] = corners[from * 3 + 2];
			q[i * 5 + 3] = uv[from * 2];
			q[i * 5 + 4] = uv[from * 2 + 1];
		}
		q[20] = nx;
		q[21] = ny;
		q[22] = nz;
		return q;
	}

	/** The right wing: the left one mirrored across x (corner order reversed so faces keep their side). */
	public static float[] mirror(float[] left) {
		float[] out = new float[left.length];
		for (int i = 0; i < left.length; i += FLOATS_PER_QUAD) {
			for (int c = 0; c < 4; c++) {
				int from = i + (3 - c) * 5;
				int to = i + c * 5;
				out[to] = -left[from];
				out[to + 1] = left[from + 1];
				out[to + 2] = left[from + 2];
				out[to + 3] = left[from + 3];
				out[to + 4] = left[from + 4];
			}
			out[i + 20] = -left[i + 20];
			out[i + 21] = left[i + 21];
			out[i + 22] = left[i + 22];
		}
		return out;
	}

	/** Number of quads in a mesh. */
	public static int quads(float[] mesh) {
		return mesh.length / FLOATS_PER_QUAD;
	}
}
