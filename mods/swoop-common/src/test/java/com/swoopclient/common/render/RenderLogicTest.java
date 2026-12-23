package com.swoopclient.common.render;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RenderLogicTest {
	/** The top face of a unit block, wound counter-clockwise seen from above (vanilla's order). */
	private static final float[] TOP = {0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0};

	@Test
	void facingOfAxisQuads() {
		assertEquals(QuadFacing.UP, QuadFacing.of(TOP));
		// The same quad wound the other way faces down.
		float[] bottom = {0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1};
		assertEquals(QuadFacing.DOWN, QuadFacing.of(bottom));
		// x = 1 face, seen from +x, counter-clockwise.
		float[] east = {1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1};
		assertEquals(QuadFacing.EAST, QuadFacing.of(east));
		float[] south = {0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1};
		assertEquals(QuadFacing.SOUTH, QuadFacing.of(south));
	}

	@Test
	void diagonalDegenerateAndBentQuadsAreAny() {
		float[] diagonal = {0, 0, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0}; // a cross-plant plane
		assertEquals(QuadFacing.ANY, QuadFacing.of(diagonal));
		float[] degenerate = {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0};
		assertEquals(QuadFacing.ANY, QuadFacing.of(degenerate));
		float[] bent = TOP.clone();
		bent[10] = 1.2f; // fourth vertex lifted off the plane
		assertEquals(QuadFacing.ANY, QuadFacing.of(bent));
	}

	@Test
	void visibilityMatchesBackFaceCulling() {
		// A top face at y = 5 is only seen from above.
		assertTrue(QuadFacing.visible(QuadFacing.UP, 5, 0, 6, 0, 0.01f));
		assertFalse(QuadFacing.visible(QuadFacing.UP, 5, 0, 4, 0, 0.01f));
		assertTrue(QuadFacing.visible(QuadFacing.UP, 5, 0, 4.995f, 0, 0.01f)); // slack
		assertTrue(QuadFacing.visible(QuadFacing.DOWN, 5, 0, 4, 0, 0.01f));
		assertFalse(QuadFacing.visible(QuadFacing.WEST, 2, 3, 0, 0, 0.01f));
		assertTrue(QuadFacing.visible(QuadFacing.ANY, 0, 0, 0, 0, 0));
		assertTrue(QuadFacing.keepsMax(QuadFacing.DOWN));
		assertFalse(QuadFacing.keepsMax(QuadFacing.UP));
		assertEquals(1, QuadFacing.axis(QuadFacing.UP));
		assertEquals(0, QuadFacing.axis(QuadFacing.EAST));
	}

	@Test
	void allocatorFirstFitAndMerging() {
		RunAllocator a = new RunAllocator(100);
		int x = a.allocate(30), y = a.allocate(30), z = a.allocate(30);
		assertEquals(0, x);
		assertEquals(30, y);
		assertEquals(60, z);
		assertEquals(-1, a.allocate(20));
		a.free(y, 30);
		assertEquals(2, a.freeRuns());
		a.free(x, 30); // merges with y's run
		assertEquals(2, a.freeRuns());
		assertEquals(0, a.allocate(60));
		a.free(0, 60);
		a.free(z, 30); // everything merges back into one run
		assertEquals(1, a.freeRuns());
		assertEquals(0, a.used());
		assertEquals(0, a.allocate(100));
	}

	@Test
	void allocatorRejectsDoubleFree() {
		RunAllocator a = new RunAllocator(10);
		int s = a.allocate(4);
		a.free(s, 4);
		assertThrows(IllegalStateException.class, () -> a.free(s, 4));
	}

	@Test
	void allocatorSurvivesRandomUse() {
		RunAllocator a = new RunAllocator(10_000);
		Random r = new Random(42);
		List<int[]> live = new ArrayList<>();
		for (int i = 0; i < 20_000; i++) {
			if (live.isEmpty() || r.nextBoolean()) {
				int n = 1 + r.nextInt(400);
				int at = a.allocate(n);
				if (at >= 0) {
					for (int[] l : live) {
						assertTrue(at + n <= l[0] || l[0] + l[1] <= at, "overlap");
					}
					live.add(new int[] {at, n});
				}
			} else {
				int[] l = live.remove(r.nextInt(live.size()));
				a.free(l[0], l[1]);
			}
		}
		for (int[] l : live) {
			a.free(l[0], l[1]);
		}
		assertEquals(0, a.used());
		assertEquals(1, a.freeRuns());
	}
}
