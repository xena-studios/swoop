package com.swoopclient.common;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class GlyphTest {
	@Test
	void everyRectangleStaysInsideItsIcon() {
		for (final Glyph g : Glyph.values()) {
			final int[] rects = {0};
			g.paint(3, 5, new Glyph.Painter() {
				@Override
				public void rect(int x, int y, int w, int h) {
					rects[0]++;
					assertTrue(w > 0 && x >= 3 && x + w <= 3 + g.width(), g + " x " + x + " width " + w);
					assertTrue(h > 0 && y >= 5 && y + h <= 5 + g.height(), g + " y " + y);
				}
			});
			assertTrue(rects[0] > 0, g + " is empty");
		}
	}

	@Test
	void rectanglesCoverExactlyTheFilledPixels() {
		final int[] pixels = {0};
		Glyph.BACK.paint(0, 0, new Glyph.Painter() {
			@Override
			public void rect(int x, int y, int w, int h) {
				pixels[0] += w * h;
			}
		});
		assertEquals(12, pixels[0]);
	}
}
