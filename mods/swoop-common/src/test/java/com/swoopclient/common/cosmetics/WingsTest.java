package com.swoopclient.common.cosmetics;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class WingsTest {
	private static final int Q = WingMesh.FLOATS_PER_QUAD;

	/** A 64x32 wing texture with the outside's texels set where {@code shape} says (rows of 32 chars, '#' solid). */
	private static int[] texture(String... rows) {
		int[] argb = new int[64 * 32];
		for (int y = 0; y < rows.length; y++) {
			for (int x = 0; x < rows[y].length(); x++) {
				if (rows[y].charAt(x) == '#') {
					argb[y * 64 + x] = 0xFF8080FF;
				}
			}
		}
		return argb;
	}

	@Test
	void anEmptyWingIsJustItsTwoFaces() {
		float[] m = WingMesh.build(64, 32, new int[64 * 32], 16, 1);
		assertEquals(2, WingMesh.quads(m));
		// Outside faces backwards, inside forwards.
		assertEquals(1f, m[22]);
		assertEquals(-1f, m[Q + 22]);
	}

	@Test
	void outsideIsSeenFromBehindWithItsRootOnTheRight() {
		float[] m = WingMesh.build(64, 32, new int[64 * 32], 16, 1);
		for (int c = 0; c < 4; c++) {
			float x = m[c * 5];
			float y = m[c * 5 + 1];
			float u = m[c * 5 + 3];
			float v = m[c * 5 + 4];
			// Outside: the root (x = 0) at the outside's right edge (u = 0.5), the tip at u = 0.
			assertEquals(x == 0 ? 0.5f : 0f, u, 1e-6);
			assertEquals(y == 0 ? 0f : 1f, v, 1e-6);
			// Inside: the root at its left edge (u = 0.5), the tip at the texture's right edge.
			assertEquals(m[Q + c * 5] == 0 ? 0.5f : 1f, m[Q + c * 5 + 3], 1e-6);
		}
	}

	@Test
	void everyFaceWindsCounterClockwiseSeenFromItsFront() {
		String r = "......####...........##########";
		String h = "......#..#...........#....######";
		float[] left = WingMesh.build(64, 32, texture(r, h, r, r), 16, 1);
		for (float[] m : new float[][] {left, WingMesh.mirror(left)}) {
			for (int i = 0; i < m.length; i += Q) {
				float ax = m[i + 5] - m[i], ay = m[i + 6] - m[i + 1], az = m[i + 7] - m[i + 2];
				float bx = m[i + 10] - m[i], by = m[i + 11] - m[i + 1], bz = m[i + 12] - m[i + 2];
				float dot = (ay * bz - az * by) * m[i + 20] + (az * bx - ax * bz) * m[i + 21] + (ax * by - ay * bx) * m[i + 22];
				assertTrue(dot > 0, "quad " + i / Q + " winds against its normal");
			}
		}
	}

	@Test
	void oneTexelGetsFourEdges() {
		// Texel at outside column 31 (the root column), row 0.
		String row = "...............................#";
		float[] m = WingMesh.build(64, 32, texture(row), 16, 1);
		assertEquals(6, WingMesh.quads(m));
		float k = 16f / 32;
		boolean root = false;
		boolean tip = false;
		for (int i = 2 * Q; i < m.length; i += Q) {
			if (m[i + 20] == -1) {
				root = true;
				assertEquals(0f, m[i]); // at the root
			}
			if (m[i + 20] == 1) {
				tip = true;
				assertEquals(k, m[i], 1e-6);
				// Its colour comes from the texel's own column.
				assertEquals((31 + 0.5f) / 64, m[i + 3], 1e-6);
			}
		}
		assertTrue(root && tip);
	}

	@Test
	void runsAreMerged() {
		// A solid 4x3 block: one quad per side, not one per texel.
		String r = "............................####";
		float[] m = WingMesh.build(64, 32, texture(r, r, r), 16, 1);
		assertEquals(2 + 4, WingMesh.quads(m));
		// The bottom edge spans the 4 texels.
		for (int i = 2 * Q; i < m.length; i += Q) {
			if (m[i + 21] == 1) {
				float xs = Math.abs(m[i] - m[i + 5]);
				assertEquals(4 * 0.5f, xs, 1e-6);
			}
		}
	}

	@Test
	void holesGetInnerEdges() {
		String full = "#############################...";
		String hole = "##############.##############...";
		float[] m = WingMesh.build(64, 32, texture(full, hole, full), 16, 1);
		int quads = WingMesh.quads(m);
		// The hole adds four one-texel edges around it.
		float[] solid = WingMesh.build(64, 32, texture(full, full, full), 16, 1);
		assertEquals(WingMesh.quads(solid) + 4, quads);
	}

	@Test
	void theRightWingMirrorsTheLeft() {
		String r = "........................########";
		float[] left = WingMesh.build(64, 32, texture(r, r), 16, 1);
		float[] right = WingMesh.mirror(left);
		assertEquals(left.length, right.length);
		for (int i = 0; i < left.length; i += Q) {
			assertEquals(-left[i + 20], right[i + 20]);
			assertEquals(left[i + 21], right[i + 21]);
			assertEquals(left[i + 22], right[i + 22]);
			// Same corners, negated x, opposite order; same texture.
			for (int c = 0; c < 4; c++) {
				int a = i + c * 5;
				int b = i + (3 - c) * 5;
				assertEquals(-left[b], right[a]);
				assertEquals(left[b + 1], right[a + 1]);
				assertEquals(left[b + 3], right[a + 3]);
			}
		}
	}

	@Test
	void largerTexturesKeepTheSameSize() {
		float[] m = WingMesh.build(128, 64, new int[128 * 64], 16, 1);
		assertEquals(16f, Math.max(Math.max(m[0], m[5]), Math.max(m[10], m[15])));
		assertEquals(16f, Math.max(Math.max(m[1], m[6]), Math.max(m[11], m[16])));
		assertThrows(IllegalArgumentException.class, () -> WingMesh.build(64, 64, new int[64 * 64], 16, 1));
	}

	@Test
	void beatsGentlyAtRest() {
		WingFlap f = new WingFlap();
		float min = Float.MAX_VALUE;
		float max = -Float.MAX_VALUE;
		for (int t = 0; t < 400; t++) {
			f.update(t, false, false);
			min = Math.min(min, f.lift());
			max = Math.max(max, f.lift());
			assertEquals(WingFlap.IDLE_SWEEP, f.sweep(), WingFlap.IDLE_BEAT * 0.3f + 0.01f);
		}
		assertEquals(WingFlap.IDLE_LIFT - WingFlap.IDLE_BEAT, min, 0.5);
		assertEquals(WingFlap.IDLE_LIFT + WingFlap.IDLE_BEAT, max, 0.5);
	}

	@Test
	void sprintingBeatsFasterAndWider() {
		assertTrue(range(true) > range(false) * 2, range(false) + " vs " + range(true));
		// More beats in the same time.
		assertTrue(beats(true) >= beats(false) * 3, beats(false) + " vs " + beats(true));
	}

	/** How far the tips travel once the state has settled. */
	private static float range(boolean fast) {
		WingFlap f = new WingFlap();
		float min = Float.MAX_VALUE;
		float max = -Float.MAX_VALUE;
		for (int t = 0; t < 200; t++) {
			f.update(t, fast, false);
			if (t > 60) {
				min = Math.min(min, f.lift());
				max = Math.max(max, f.lift());
			}
		}
		return max - min;
	}

	/** Upstrokes counted over 10 s, once settled. */
	private static int beats(boolean fast) {
		WingFlap f = new WingFlap();
		int n = 0;
		boolean above = false;
		for (int t = 0; t < 260; t++) {
			f.update(t, fast, false);
			boolean a = f.lift() > WingFlap.IDLE_LIFT;
			if (t > 60 && a && !above) {
				n++;
			}
			above = a;
		}
		return n;
	}

	@Test
	void sneakingFoldsTheWingsBack() {
		WingFlap f = new WingFlap();
		for (int t = 0; t < 100; t++) {
			f.update(t, false, true);
		}
		assertTrue(f.sweep() > WingFlap.FOLDED_SWEEP - 2, "sweep " + f.sweep());
		assertTrue(f.lift() < 0, "lift " + f.lift());
	}

	@Test
	void changesEaseInWithoutJumps() {
		WingFlap f = new WingFlap();
		float lastLift = Float.NaN;
		float lastSweep = Float.NaN;
		for (int i = 0; i < 400; i++) {
			float t = i * 0.25f; // four frames a tick
			f.update(t, i > 100 && i < 200, i >= 200 && i < 300);
			if (!Float.isNaN(lastLift)) {
				assertTrue(Math.abs(f.lift() - lastLift) < 4f, "lift jumps at frame " + i + ": " + lastLift + " -> " + f.lift());
				assertTrue(Math.abs(f.sweep() - lastSweep) < 4f, "sweep jumps at frame " + i + ": " + lastSweep + " -> " + f.sweep());
			}
			lastLift = f.lift();
			lastSweep = f.sweep();
		}
	}

	@Test
	void timeGoingBackwardsDoesNotSpin() {
		WingFlap f = new WingFlap();
		f.update(1000, false, false);
		float s = f.lift();
		f.update(5, false, false); // respawned: age restarted
		assertEquals(s, f.lift(), 1e-4);
	}
}
