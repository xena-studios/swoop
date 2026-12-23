package com.swoopclient.mc.gui;

import com.swoopclient.common.Brand;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Spring;

/**
 * Swoop's animated menu background: warm near-black, a soft white light drifting very slowly,
 * two faint lines running across it like currents of air, and specks of dust
 * floating up through the light. Deterministic from the clock, so it needs no state or ticking.
 */
public final class Backdrop {
	private static final int DUST = 40;
	private static final int CURRENTS = 2;
	private static final long START = Motion.nanos();
	/** The pointer's pull on the light, -1..1 per axis, eased so the light drifts after it. */
	private static final Spring PULL_X = new Spring(0, 60, 15);
	private static final Spring PULL_Y = new Spring(0, 60, 15);

	private Backdrop() {
	}

	public static void render(int width, int height) {
		render(width, height, width / 2, height / 2);
	}

	/**
	 * With the pointer at (mouseX, mouseY): the light leans a little toward it and the dust a
	 * little less, so the layers read as having depth.
	 */
	public static void render(int width, int height, int mouseX, int mouseY) {
		float t = (Motion.nanos() - START) / 1_000_000_000f;
		float px = PULL_X.update(width > 0 ? (mouseX / (float) width - 0.5f) * 2 : 0);
		float py = PULL_Y.update(height > 0 ? (mouseY / (float) height - 0.5f) * 2 : 0);
		if (Motion.reduced()) {
			px = 0;
			py = 0;
		}
		Draw.rect(0, 0, width, height, Brand.BG);

		// Soft light, drifting very slowly.
		int big = (int) (Math.max(width, height) * 1.1f);
		float lx = px * 18;
		float ly = py * 12;
		Draw.glow(lx + width * (0.5f + 0.18f * (float) Math.sin(t * 0.07f)), ly + height * (0.58f + 0.08f * (float) Math.cos(t * 0.05f)), big,
				Brand.withAlpha(Brand.TEXT, 0.07f));
		Draw.glow(lx * 1.6f + width * (0.15f + 0.08f * (float) Math.cos(t * 0.09f + 1)), ly * 1.6f + height * (0.2f + 0.1f * (float) Math.sin(t * 0.06f)), big / 2,
				Brand.withAlpha(Brand.TEXT, 0.035f));

		// Air: long, gently bending lines across the screen, barely there, shifting slowly.
		for (int v = 0; v < CURRENTS; v++) {
			current(width, height, t, v, lx * 0.4f, ly * 0.4f);
		}

		// Dust: each speck floats up at its own pace, sways, and fades in and out.
		for (int i = 0; i < DUST; i++) {
			float seed = hash(i);
			float speed = 2 + 5 * hash(i + 100);
			float travel = height + 20;
			float y = height + 10 - ((t * speed + seed * travel) % travel);
			float depth = 0.3f + 0.7f * hash(i + 500);
			float x = (hash(i + 200) * width + 9 * (float) Math.sin(t * (0.25f + 0.3f * seed) + i) + px * 6 * depth + width) % width;
			float life = (float) Math.sin(Math.PI * Math.max(0, Math.min(1, y / (float) height)));
			float twinkle = 0.6f + 0.4f * (float) Math.sin(t * (1 + 2 * seed) + i * 1.7f);
			int size = hash(i + 300) > 0.85f ? 2 : 1;
			Draw.rect((int) x, (int) (y + py * 4 * depth), size, size, Brand.withAlpha(Brand.TEXT, 0.5f * depth * life * twinkle));
		}

		// Darken the edges a touch so the centre reads first.
		vignette(width, height);
	}

	/** One line of air: a wavy line from the left edge to the right, as short joined runs of pixels. */
	private static void current(int width, int height, float t, int v, float dx, float dy) {
		float base = height * (0.3f + 0.42f * v + 0.04f * (float) Math.sin(t * 0.03f + v * 2));
		float tilt = (v == 0 ? 0.22f : -0.16f) * height;
		float f1 = 1.7f + 0.9f * v;
		float f2 = 4.3f + 1.3f * v;
		int colour = Brand.withAlpha(Brand.TEXT, v == 0 ? 0.05f : 0.035f);
		int step = 3;
		int prev = Integer.MIN_VALUE;
		for (int x = -step; x <= width + step; x += step) {
			float u = x / (float) Math.max(1, width);
			float y = base + dy + tilt * (u - 0.5f)
					+ height * 0.06f * (float) Math.sin(u * f1 * Math.PI + t * 0.05f + v)
					+ height * 0.015f * (float) Math.sin(u * f2 * Math.PI - t * 0.08f + v * 3);
			int yi = Math.round(y);
			if (prev != Integer.MIN_VALUE) {
				Draw.rect(Math.round(x - step + dx), Math.min(prev, yi), step, Math.abs(yi - prev) + 1, colour);
			}
			prev = yi;
		}
	}

	private static void vignette(int width, int height) {
		int band = height / 4;
		for (int i = 0; i < band; i += 2) {
			float a = 0.35f * (1 - i / (float) band);
			Draw.rect(0, height - i - 2, width, 2, Brand.withAlpha(0xFF000000, a));
			Draw.rect(0, i, width, 2, Brand.withAlpha(0xFF000000, a * 0.6f));
		}
	}

	private static float hash(int n) {
		int h = n * 0x45d9f3b;
		h = ((h >>> 16) ^ h) * 0x45d9f3b;
		h = (h >>> 16) ^ h;
		return (h & 0xFFFF) / 65535f;
	}
}
