package com.swoopclient.common.hud;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Locale;
import java.util.Random;

import org.junit.jupiter.api.Test;

class HudTextTest {
	@Test
	void decimalMatchesStringFormat() {
		Locale saved = Locale.getDefault(Locale.Category.FORMAT);
		try {
			for (Locale l : new Locale[] {Locale.ROOT, Locale.GERMANY, Locale.FRANCE, Locale.forLanguageTag("ar-EG"), Locale.forLanguageTag("hi-IN-u-nu-deva")}) {
				Locale.setDefault(Locale.Category.FORMAT, l);
				Random r = new Random(42);
				StringBuilder b = new StringBuilder();
				for (int i = 0; i < 200_000; i++) {
					double v;
					switch (i % 4) {
						case 0: v = r.nextDouble() * 100; break;
						case 1: v = r.nextInt(100000) / 1000.0; break; // exact decimals, halves included
						case 2: v = (r.nextInt(20000) + 0.5) / 100.0; break; // halfway at 1 decimal and below
						default: v = r.nextDouble() * 1e6; break;
					}
					for (int d = 0; d <= 3; d++) {
						b.setLength(0);
						Decimal.append(b, v, d);
						assertEquals(String.format("%." + d + "f", v), b.toString(), "value " + v + " places " + d + " in " + l);
					}
				}
				for (double v : new double[] {0, 0.05, 0.15, 0.25, 0.35, 0.45, 0.95, 9.95, 99.95, 1.005, 2.675, 0.0005, 1e-9, 16.65, 33.35}) {
					for (int d = 0; d <= 3; d++) {
						b.setLength(0);
						assertEquals(String.format("%." + d + "f", v), Decimal.append(b, v, d).toString(), "value " + v + " places " + d);
					}
				}
			}
		} finally {
			Locale.setDefault(Locale.Category.FORMAT, saved);
		}
	}

	@Test
	void textSlotKeepsTheSameStringWhileTheValueIsTheSame() {
		TextSlot t = new TextSlot();
		String a = t.of(144);
		assertEquals("144", a);
		assertSame(a, t.of(144));
		String b = t.of(60);
		assertEquals("60", b);
		assertSame(b, t.of(60, ""));
		assertEquals("60 ms", t.of(60, " ms"));
		assertTrue(t.changed(1, 2, "x"));
		assertFalse(t.changed(1, 2, "x"));
		t.start().append("60 ms");
		String same = t.get();
		assertSame(same, t.done(), "equal text keeps the old string");
		t.start().append("61 ms");
		assertNotSame(same, t.done());
	}

	@Test
	void joinCacheReturnsTheSameJoinedString() {
		JoinCache j = new JoinCache(16);
		String x = j.of("X", ": ", "12");
		assertEquals("X: 12", x);
		assertSame(x, j.of("X", ": ", "12"));
		assertSame("abc", j.of("abc", ""));
		assertEquals("Y: 3", j.of("Y", ": ", "3"));
	}

	@Test
	void widthCacheRemembersUntilCleared() {
		WidthCache w = new WidthCache(8);
		assertEquals(WidthCache.MISSING, w.get("FPS"));
		w.put("FPS", 17);
		assertEquals(17, w.get("FPS"));
		assertEquals(17, w.get(new String("FPS")));
		w.clear();
		assertEquals(WidthCache.MISSING, w.get("FPS"));
	}

	@Test
	void clockTextChangesOncePerSecond() {
		ClockText c = new ClockText();
		long t = 1_800_000_000_000L;
		String a = c.get(t, false, true);
		assertSame(a, c.get(t + 999 - t % 1000, false, true));
		assertEquals(new java.text.SimpleDateFormat("HH:mm:ss").format(new java.util.Date(t + 1000)), c.get(t + 1000, false, true));
		assertEquals(new java.text.SimpleDateFormat("h:mm a").format(new java.util.Date(t)), c.get(t, true, false));
	}

	@Test
	void rowsGrow() {
		Rows r = new Rows();
		for (int i = 0; i < 20; i++) {
			r.add("L" + i, "V" + i);
		}
		assertEquals(20, r.size());
		assertEquals("V19", r.value(19));
		r.clear();
		assertTrue(r.isEmpty());
	}
}
