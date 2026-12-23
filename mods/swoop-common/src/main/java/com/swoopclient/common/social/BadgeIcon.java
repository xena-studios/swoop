package com.swoopclient.common.social;

/**
 * The Swoop badge drawn by Swoop players' names (docs/core-social.md, hook 4): an 8x8 pixel
 * version of the bird, in the brand's monotone, lit from the top left. Kept here as pixels so every
 * version draws the same thing, either uploaded once as a texture ({@link #argb()}) or drawn with
 * filled rectangles row by row.
 */
public final class BadgeIcon {
	public static final int SIZE = 8;

	/** '.' clear, 'm' body, 'h' highlight, 's' shade. */
	private static final String[] ROWS = {
			"......mm",
			".hhhhmm.",
			"hh......",
			"hmmmmm..",
			"..mmmmmm",
			".....ms.",
			".mmmms..",
			"ss......",
	};

	private static final int BODY = 0xFFD9D9DC;
	private static final int HIGHLIGHT = 0xFFFFFFFF;
	private static final int SHADE = 0xFF9A9AA0;

	private BadgeIcon() {
	}

	/** The pixels, row by row, as ARGB. Transparent pixels are 0. */
	public static int[] argb() {
		int[] out = new int[SIZE * SIZE];
		for (int y = 0; y < SIZE; y++) {
			for (int x = 0; x < SIZE; x++) {
				out[y * SIZE + x] = color(ROWS[y].charAt(x));
			}
		}
		return out;
	}

	private static int color(char c) {
		switch (c) {
			case 'm':
				return BODY;
			case 'h':
				return HIGHLIGHT;
			case 's':
				return SHADE;
			default:
				return 0;
		}
	}

	/** How far the name moves right to make room: the badge and one pixel of space. */
	public static int nameOffset() {
		return SIZE + 1;
	}
}
