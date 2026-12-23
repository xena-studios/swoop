package com.swoopclient.common.menus;

import java.util.List;

/** Snapping for drag editors: a box's start, centre or end jumps to a nearby guide line. */
public final class Snap {
	private Snap() {
	}

	/**
	 * @param start the box's left (or top) edge
	 * @param size its width (or height)
	 * @param lines guide positions
	 * @param threshold how close (pixels) an edge or the centre must be to snap
	 * @return {new start, the guide it snapped to or NaN}
	 */
	public static float[] snap(float start, float size, List<Float> lines, float threshold) {
		float best = threshold + 1;
		float[] out = {start, Float.NaN};
		float[] anchors = {0, size / 2, size};
		for (float line : lines) {
			for (float a : anchors) {
				float d = Math.abs(start + a - line);
				if (d < best) {
					best = d;
					out[0] = line - a;
					out[1] = line;
				}
			}
		}
		return out;
	}
}
