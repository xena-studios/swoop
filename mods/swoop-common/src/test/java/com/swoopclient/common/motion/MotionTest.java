package com.swoopclient.common.motion;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class MotionTest {
	private long now;
	private boolean reduced;

	@BeforeEach
	void fakeClock() {
		now = 1_000_000_000L;
		reduced = false;
		Motion.setClock(new Motion.Clock() {
			@Override
			public long nanos() {
				return now;
			}
		});
		Motion.setReducedFlag(new Motion.Flag() {
			@Override
			public boolean isOn() {
				return reduced;
			}
		});
	}

	@AfterEach
	void realClock() {
		Motion.setClock(new Motion.Clock() {
			@Override
			public long nanos() {
				return System.nanoTime();
			}
		});
		Motion.setReducedFlag(new Motion.Flag() {
			@Override
			public boolean isOn() {
				return false;
			}
		});
	}

	private void advance(int ms) {
		now += ms * 1_000_000L;
	}

	@Test
	void curvesStartAndEndInPlaceAndOnlyRise() {
		assertEquals(0, Ease.out(0), 0);
		assertEquals(1, Ease.out(1), 0);
		assertEquals(0, Ease.inOut(0), 0);
		assertEquals(1, Ease.inOut(1), 0);
		float prevOut = 0;
		float prevInOut = 0;
		for (int i = 1; i <= 100; i++) {
			float t = i / 100f;
			assertTrue(Ease.out(t) >= prevOut);
			assertTrue(Ease.inOut(t) >= prevInOut);
			prevOut = Ease.out(t);
			prevInOut = Ease.inOut(t);
		}
		// A strong ease-out is most of the way there early on.
		assertTrue(Ease.out(0.3f) > 0.75f);
		// Ease-in-out is slow at both ends and about halfway at the middle.
		assertTrue(Ease.inOut(0.1f) < 0.05f && Ease.inOut(0.9f) > 0.95f);
		assertEquals(0.5f, Ease.inOut(0.5f), 0.12f);
	}

	@Test
	void tweenReachesItsTarget() {
		Tween t = new Tween(0);
		t.animateTo(10, 200);
		assertEquals(0, t.get(), 0.001f);
		advance(100);
		float mid = t.get();
		assertTrue(mid > 5 && mid < 10, "eased past halfway at half time: " + mid);
		advance(150);
		assertEquals(10, t.get(), 0);
		assertFalse(t.running());
	}

	@Test
	void retargetingStartsFromTheCurrentValue() {
		Tween t = new Tween(0);
		t.animateTo(100, 200);
		advance(60);
		float before = t.get();
		t.animateTo(0, 200);
		// No jump at the moment of the interruption.
		assertEquals(before, t.get(), 0.001f);
		advance(300);
		assertEquals(0, t.get(), 0);
	}

	@Test
	void reduceMotionFinishesInstantly() {
		reduced = true;
		Tween t = new Tween(0).animateTo(1, 500);
		assertEquals(1, t.get(), 0);
		Spring s = Spring.snappy(0);
		assertEquals(50, s.update(50), 0);
		assertEquals(1, Motion.progress(now, 100, 300), 0);
	}

	@Test
	void springSettlesWithoutOvershoot() {
		Spring s = Spring.snappy(0);
		float max = 0;
		for (int i = 0; i < 60; i++) {
			advance(8);
			max = Math.max(max, s.update(10));
		}
		assertEquals(10, s.get(), 0);
		assertTrue(max <= 10.001f, "overshot to " + max);
	}

	@Test
	void colorsBlendPerChannel() {
		assertEquals(0xFF000000, Ease.lerpColor(0xFF000000, 0xFFFFFFFF, 0));
		assertEquals(0xFFFFFFFF, Ease.lerpColor(0xFF000000, 0xFFFFFFFF, 1));
		int mid = Ease.lerpColor(0x00000000, 0xFFFFFFFF, 0.5f);
		for (int shift = 0; shift < 32; shift += 8) {
			assertEquals(128, mid >>> shift & 255, 1);
		}
	}
}
