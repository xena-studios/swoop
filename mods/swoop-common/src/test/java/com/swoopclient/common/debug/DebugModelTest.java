package com.swoopclient.common.debug;

import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DebugModelTest {
	@Test
	void levels() {
		assertEquals(Level.GOOD, Level.higherIsBetter(144, 60, 30));
		assertEquals(Level.WARN, Level.higherIsBetter(45, 60, 30));
		assertEquals(Level.BAD, Level.higherIsBetter(12, 60, 30));
		assertEquals(Level.GOOD, Level.lowerIsBetter(40, 80, 150));
		assertEquals(Level.WARN, Level.lowerIsBetter(100, 80, 150));
		assertEquals(Level.BAD, Level.lowerIsBetter(400, 80, 150));
	}

	@Test
	void frameStatsOverWrappedRing() {
		long ms = 1_000_000L;
		long[] ring = new long[8];
		// Oldest sample at index 6, wraps round; index 3 is where the next one goes (empty).
		ring[6] = 10 * ms;
		ring[7] = 20 * ms;
		ring[0] = 10 * ms;
		ring[1] = 40 * ms;
		ring[2] = 20 * ms;
		FrameStats s = new FrameStats().compute(ring, 6, 3);
		assertEquals(5, s.count);
		assertEquals(10, s.minMs, 1e-9);
		assertEquals(40, s.maxMs, 1e-9);
		assertEquals(20, s.avgMs, 1e-9);
		assertEquals(25, s.low1Fps, 1e-9); // the single slowest frame: 40 ms
	}

	@Test
	void frameStatsEmpty() {
		FrameStats s = new FrameStats().compute(new long[240], 0, 0);
		assertEquals(0, s.count);
		assertEquals(0, s.avgMs, 0);
	}

	@Test
	void tpsFromWorldTime() {
		TpsEstimator t = new TpsEstimator();
		long second = 1_000_000_000L;
		assertTrue(Double.isNaN(t.tps()));
		// A healthy server: 20 ticks per second, time arrives once a second.
		for (int i = 0; i <= 6; i++) {
			t.sample(1000 + 20L * i, i * second);
		}
		assertEquals(20, t.tps(), 0.01);

		// A lagging server: 10 ticks per second.
		TpsEstimator lag = new TpsEstimator();
		for (int i = 0; i <= 6; i++) {
			lag.sample(500 + 10L * i, i * second);
		}
		assertEquals(10, lag.tps(), 0.01);
	}

	@Test
	void tpsIgnoresRepeatsCapsAndResets() {
		TpsEstimator t = new TpsEstimator();
		long second = 1_000_000_000L;
		t.sample(100, 0);
		t.sample(100, second / 2); // same time again: ignored
		t.sample(250, 6 * second); // 150 ticks in 6 s = 25: capped
		assertEquals(20, t.tps(), 0);
		t.sample(5, 7 * second); // time went backwards: new world
		assertTrue(Double.isNaN(t.tps()));
	}

	@Test
	void layoutColumns() {
		List<SectionLayout.Slot> slots = Arrays.asList(
				new SectionLayout.Slot("performance", "left", 1),
				new SectionLayout.Slot("position", "left", 2),
				new SectionLayout.Slot("target", "right", 3),
				new SectionLayout.Slot("system", "right", 1),
				new SectionLayout.Slot("server", "hidden", 1),
				new SectionLayout.Slot("extra", "left", 2));
		assertEquals(Arrays.asList("performance", "position", "extra"), SectionLayout.column(slots, "left"));
		assertEquals(Arrays.asList("system", "target"), SectionLayout.column(slots, "right"));
		assertTrue(SectionLayout.column(slots, "hidden").contains("server"));
	}
}
