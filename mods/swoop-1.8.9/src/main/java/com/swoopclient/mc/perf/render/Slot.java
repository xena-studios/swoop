package com.swoopclient.mc.perf.render;

/** One section layer's geometry inside a region buffer: a contiguous run of vertices, by face group. */
public final class Slot {
	final Region region;
	final int layer;
	final int generation;
	Page page;
	/** First vertex in the page. */
	int offset;
	/** Vertices per face group, stored one group after another. */
	final int[] count = new int[RegionRenderer.GROUPS];
	/** Per axis group, the plane past which the camera must be to see any of its faces (region space). */
	final float[] plane = new float[6];

	Slot(Region region, int layer, int generation) {
		this.region = region;
		this.layer = layer;
		this.generation = generation;
	}

	int total() {
		int t = 0;
		for (int c : count) {
			t += c;
		}
		return t;
	}
}
