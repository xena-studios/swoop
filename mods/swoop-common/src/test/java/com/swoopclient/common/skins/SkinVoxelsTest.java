package com.swoopclient.common.skins;

import com.swoopclient.common.skins.SkinVoxels.Part;
import com.swoopclient.common.skins.SkinVoxels.Skin;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class SkinVoxelsTest {
	private static Skin blank(int w, int h) {
		return new Skin(w, h, new int[w * h]);
	}

	private static void fill(Skin s, int u0, int v0, int u1, int v1) {
		for (int v = v0; v < v1; v++) {
			for (int u = u0; u < u1; u++) {
				s.argb[v * s.width + u] = 0xFF336699;
			}
		}
	}

	private static final class Collect implements SkinVoxels.Sink {
		final List<float[]> quads = new ArrayList<float[]>();
		final List<float[]> uvs = new ArrayList<float[]>();
		final List<float[]> normals = new ArrayList<float[]>();

		@Override
		public void quad(float[] corners, float[] uv, float nx, float ny, float nz) {
			quads.add(corners.clone());
			uvs.add(uv.clone());
			normals.add(new float[] {nx, ny, nz});
		}
	}

	@Test
	void blankSkinMakesNothing() {
		Collect c = new Collect();
		assertEquals(0, SkinVoxels.build(blank(64, 64), Part.HAT, 1f, c));
		assertTrue(c.quads.isEmpty());
	}

	@Test
	void onePixelIsOneVoxelWithFiveFaces() {
		Skin s = blank(64, 64);
		fill(s, 40, 8, 41, 9); // hat front, top-left pixel
		Collect c = new Collect();
		assertEquals(1, SkinVoxels.build(s, Part.HAT, 1f, c));
		assertEquals(5, c.quads.size()); // the face against the head is never drawn
		for (float[] n : c.normals) {
			assertFalse(n[2] == 1f, "no face towards the head (front grid normal is -Z)");
		}
	}

	@Test
	void fullHatClosesUpWithoutOverlaps() {
		Skin s = blank(64, 64);
		fill(s, 32, 0, 64, 16); // the whole hat region
		Collect c = new Collect();
		int voxels = SkinVoxels.build(s, Part.HAT, 1f, c);
		assertEquals(6 * 64, voxels);
		// Rows merge: per face 8 outer quads, 2 run ends per row, and one strip on the top and
		// bottom rows' open edges.
		assertEquals(6 * (8 + 16 + 2), c.quads.size());
		// The outer faces tile the inflated head's surface: total area = 6 faces of (8 + 2t)^2.
		float area = 0;
		for (int i = 0; i < c.quads.size(); i++) {
			float[] n = c.normals.get(i);
			float[] q = c.quads.get(i);
			if (onOuterShell(q, n)) {
				area += area(q);
			}
		}
		assertEquals(6 * 10f * 10f, area, 0.01f);
	}

	private static boolean onOuterShell(float[] q, float[] n) {
		int axis = n[0] != 0 ? 0 : n[1] != 0 ? 1 : 2;
		float c = q[axis];
		// Head box -4..4 (y: -8..0) inflated by 1.
		float[][] shell = {{-5, 5}, {-9, 1}, {-5, 5}};
		float want = (n[axis] > 0 ? shell[axis][1] : shell[axis][0]);
		return Math.abs(c - want) < 1e-4;
	}

	private static float area(float[] q) {
		float[] ab = {q[3] - q[0], q[4] - q[1], q[5] - q[2]};
		float[] ad = {q[9] - q[0], q[10] - q[1], q[11] - q[2]};
		float[] x = cross(ab, ad);
		return (float) Math.sqrt(x[0] * x[0] + x[1] * x[1] + x[2] * x[2]);
	}

	private static float[] cross(float[] a, float[] b) {
		return new float[] {a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]};
	}

	@Test
	void quadsWindCounterClockwiseAroundTheirNormal() {
		Skin s = blank(64, 64);
		fill(s, 0, 0, 64, 64);
		Collect c = new Collect();
		SkinVoxels.build(s, Part.JACKET, 1f, c);
		assertFalse(c.quads.isEmpty());
		for (int i = 0; i < c.quads.size(); i++) {
			float[] q = c.quads.get(i);
			float[] n = c.normals.get(i);
			float[] x = cross(new float[] {q[3] - q[0], q[4] - q[1], q[5] - q[2]},
					new float[] {q[6] - q[3], q[7] - q[4], q[8] - q[5]});
			float dot = x[0] * n[0] + x[1] * n[1] + x[2] * n[2];
			assertTrue(dot > 0, "quad " + i + " winds against its normal");
		}
	}

	@Test
	void legacySkinsOnlyHaveTheHat() {
		Skin s = blank(64, 32);
		fill(s, 0, 0, 64, 32);
		assertEquals(0, SkinVoxels.build(s, Part.JACKET, 1f, new Collect()));
		assertTrue(SkinVoxels.build(s, Part.HAT, 1f, new Collect()) > 0);
	}

	@Test
	void hdSkinsSampleTheirCentrePixel() {
		Skin s = blank(128, 128);
		// One 64-space texel = a 2×2 block; only the centre sample (1,1 in the block) counts.
		s.argb[(8 * 2 + 1) * 128 + (40 * 2 + 1)] = 0xFF000000;
		assertEquals(1, SkinVoxels.build(s, Part.HAT, 1f, new Collect()));
	}

	@Test
	void blankDetection() {
		assertTrue(blank(64, 64).isBlank());
		Skin s = blank(64, 64);
		fill(s, 0, 0, 1, 1);
		assertFalse(s.isBlank());
	}

	@Test
	void mergedFacesMapEachTexelToItsVoxel() {
		Skin s = blank(64, 64);
		fill(s, 40, 8, 44, 9); // four texels in a row on the hat's front
		Collect c = new Collect();
		assertEquals(4, SkinVoxels.build(s, Part.HAT, 1f, c));
		assertEquals(5, c.quads.size()); // one outer face, two ends, two strips
		for (int i = 0; i < c.quads.size(); i++) {
			float[] uv = c.uvs.get(i);
			for (int k = 0; k < 4; k++) {
				assertTrue(uv[k * 2] >= 40 && uv[k * 2] <= 44, "u inside the run");
				assertTrue(uv[k * 2 + 1] >= 8 && uv[k * 2 + 1] <= 9, "v inside the row");
			}
		}
	}

	@Test
	void mergingCutsTheQuadCount() {
		Skin s = blank(64, 64);
		fill(s, 0, 0, 64, 64);
		Collect c = new Collect();
		int voxels = 0;
		for (Part p : Part.values()) {
			if (p == Part.LEFT_SLEEVE_SLIM || p == Part.RIGHT_SLEEVE_SLIM) {
				continue;
			}
			voxels += SkinVoxels.build(s, p, 1f, c);
		}
		assertTrue(c.quads.size() * 3 < voxels * 5, "merged: " + c.quads.size() + " quads for " + voxels + " voxels");
	}
}
