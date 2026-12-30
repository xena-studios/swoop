package com.swoopclient.common;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GlyphTest {
	@Test
	void everyRunStaysInsideItsIcon() {
		for (final Glyph g : Glyph.values()) {
			final int[] runs = {0};
			g.paint(3, 5, new Glyph.Painter() {
				@Override
				public void run(int x, int y, int length) {
					runs[0]++;
					assertTrue(length > 0 && x >= 3 && x + length <= 3 + g.width(), g + " x " + x + " length " + length);
					assertTrue(y >= 5 && y < 5 + g.height(), g + " y " + y);
				}
			});
			assertTrue(runs[0] > 0, g + " is empty");
		}
	}

	@Test
	void runsCoverExactlyTheFilledPixels() {
		final int[] pixels = {0};
		Glyph.BACK.paint(0, 0, new Glyph.Painter() {
			@Override
			public void run(int x, int y, int length) {
				pixels[0] += length;
			}
		});
		assertEquals(12, pixels[0]);
	}
}
