package com.swoopclient.mc.skins;

import java.util.ArrayList;
import java.util.List;

/**
 * Fewer quads for a skin's 3D layer, with the same picture: two quads facing the same way that
 * share a whole edge (same corners, same texture coordinates there) and continue each other in
 * a straight line, with the texture running on at the same rate, become one quad. A row of
 * voxel faces in a skin is exactly that (each samples the next pixel along), so long runs of
 * opaque pixels collapse to a few quads. Done once per skin, off the render thread.
 *
 * <p>Quads are 23 floats: four corners of (x, y, z, u, v), then the normal.
 */
final class MeshMerge {
	private static final float EPS = 1e-4f;

	private MeshMerge() {
	}

	static List<float[]> merge(List<float[]> in) {
		List<float[]> quads = new ArrayList<float[]>(in);
		boolean changed = true;
		while (changed) { // a few passes: a grown quad can meet one checked before it
			changed = false;
			for (int i = 0; i < quads.size(); i++) {
				for (int j = i + 1; j < quads.size(); j++) {
					float[] m = join(quads.get(i), quads.get(j));
					if (m != null) {
						quads.set(i, m);
						quads.remove(j);
						changed = true;
						j = i; // the grown quad may now meet any other
					}
				}
			}
		}
		return quads;
	}

	/** A and B as one quad, or null when they can't be. */
	static float[] join(float[] a, float[] b) {
		if (!near(a[20], b[20]) || !near(a[21], b[21]) || !near(a[22], b[22])) {
			return null;
		}
		for (int e = 0; e < 4; e++) {
			int q = e;
			int r = (e + 1) % 4;
			// The same edge, walked the other way round in B (both quads wind the same way).
			for (int f = 0; f < 4; f++) {
				int bq = (f + 1) % 4;
				int br = f;
				if (!same(a, q, b, bq) || !same(a, r, b, br)) {
					continue;
				}
				int p = (e + 3) % 4; // A's corner before q
				int s = (e + 2) % 4; // A's corner after r
				int qq = (f + 2) % 4; // B's corner after bq: continues the line p -> q
				int rr = (f + 3) % 4; // B's corner before br: continues the line s -> r
				if (!straight(a, p, q, b, qq) || !straight(a, s, r, b, rr)) {
					return null;
				}
				float[] out = new float[23];
				copy(a, p, out, 0);
				copy(b, qq, out, 1);
				copy(b, rr, out, 2);
				copy(a, s, out, 3);
				// Keep A's winding: corners in order p, q', r', s.
				out[20] = a[20];
				out[21] = a[21];
				out[22] = a[22];
				return out;
			}
		}
		return null;
	}

	/** Corner i of A equals corner j of B, position and texture. */
	private static boolean same(float[] a, int i, float[] b, int j) {
		for (int k = 0; k < 5; k++) {
			if (!near(a[i * 5 + k], b[j * 5 + k])) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Corners A.p -> A.q -> B.c lie on one line and the texture changes at the same rate along
	 * it (in all five coordinates the step q -> c is a positive multiple of p -> q).
	 */
	private static boolean straight(float[] a, int p, int q, float[] b, int c) {
		float k = Float.NaN;
		for (int i = 0; i < 5; i++) {
			float d1 = a[q * 5 + i] - a[p * 5 + i];
			float d2 = b[c * 5 + i] - a[q * 5 + i];
			if (Math.abs(d1) < EPS) {
				if (Math.abs(d2) >= EPS) {
					return false;
				}
				continue;
			}
			float ratio = d2 / d1;
			if (ratio <= 0) {
				return false;
			}
			if (Float.isNaN(k)) {
				k = ratio;
			} else if (Math.abs(ratio - k) > 1e-3f) {
				return false;
			}
		}
		return !Float.isNaN(k);
	}

	private static void copy(float[] src, int corner, float[] dst, int at) {
		System.arraycopy(src, corner * 5, dst, at * 5, 5);
	}

	private static boolean near(float x, float y) {
		return Math.abs(x - y) < EPS;
	}
}
