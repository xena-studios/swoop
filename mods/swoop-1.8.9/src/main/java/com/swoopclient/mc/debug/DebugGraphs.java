package com.swoopclient.mc.debug;

import com.swoopclient.common.Brand;
import com.swoopclient.common.debug.FrameStats;
import com.swoopclient.common.debug.Level;
import com.swoopclient.mc.gui.Draw;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.util.Window;
import net.minecraft.util.MetricsData;

/**
 * Better F3's graphs, along the bottom of the screen: frame time (bars, coloured by how slow
 * each frame was, with a smoothed average line), FPS (smoothed line) and heap memory.
 */
final class DebugGraphs {
	private static final int H = 44;
	private static final int PAD = 4;
	/** Smoothing for the lines: each point moves this far towards the newest sample. */
	private static final float SMOOTH = 0.15f;

	private static final float[] scratch = new float[240];
	/** One graph with its title row and the gap above it. */
	static final int BLOCK = H + 18;

	/** Height the left-hand graphs take at the bottom of the screen. */
	static int leftHeight(BetterF3 f3) {
		int n = (f3.frameGraph.isOn() ? 1 : 0) + (f3.fpsGraph.isOn() ? 1 : 0);
		return n == 0 ? 0 : n * BLOCK + PAD;
	}

	static int rightHeight(BetterF3 f3) {
		return f3.memoryGraph.isOn() ? BLOCK + PAD : 0;
	}

	private DebugGraphs() {
	}

	static void render(MinecraftClient client, Window window, BetterF3 f3, boolean swoop, boolean profilerOpen) {
		TextRenderer font = client.textRenderer;
		int sw = window.getWidth();
		int sh = window.getHeight();
		int width = Math.min(200, sw / 2 - 12);
		int y = sh - PAD - H;
		MetricsData m = DebugScreen.metrics(client);
		FrameStats st = DebugData.frameStats(client);
		if (f3.frameGraph.isOn()) {
			frameTime(font, m, st, PAD, y, width, swoop);
			y -= BLOCK;
		}
		if (f3.fpsGraph.isOn()) {
			fps(font, m, st, PAD, y, width, swoop);
		}
		// Vanilla's profiler chart (F3 + Shift) sits bottom right; leave it room.
		if (f3.memoryGraph.isOn() && !profilerOpen) {
			memory(font, f3.memory, sw - PAD - width, sh - PAD - H, width, swoop);
		}
	}

	private static void frame(int x, int y, int w, boolean swoop) {
		if (swoop) {
			Draw.pixelBlock(x - 3, y - 13, w + 6, H + 18, 2, 0xD81C1C1C, 0xD80A0A0A);
		} else {
			Draw.rect(x, y, w, H, 0x90505050);
		}
	}

	private static void title(TextRenderer font, String title, String right, int x, int y, int w, boolean swoop) {
		Draw.text(font, title, x, y - 10, swoop ? Brand.ACCENT : 0xFFFFFF55, !swoop);
		Draw.text(font, right, x + w - font.getStringWidth(right), y - 10, swoop ? Brand.TEXT_MUTED : 0xFFE0E0E0, !swoop);
	}

	/** Frame times as bars, oldest left; 60 and 30 FPS reference lines. */
	private static void frameTime(TextRenderer font, MetricsData m, FrameStats st, int x, int y, int w, boolean swoop) {
		frame(x, y, w, swoop);
		title(font, "FRAME TIME", String.format("%.1f ms avg", st.avgMs), x, y, w, swoop);
		long[] samples = m.getSamples();
		int n = samples.length;
		int start = m.getStartIndex();
		int end = m.getCurrentIndex();
		int count = Math.floorMod(end - start, n);
		// Scale: 50 ms fills the graph (20 FPS), so 16.7 ms sits at a third.
		double full = 50;
		float avg = -1;
		int smoothY = -1;
		for (int i = 0; i < w; i++) {
			int idx = count - w + i;
			if (idx < 0) {
				continue;
			}
			long v = samples[(start + idx) % n];
			if (v <= 0) {
				continue;
			}
			double ms = v / 1e6;
			int bh = (int) Math.min(H, Math.round(ms / full * H));
			int c = DebugScreen.levelColor(Level.lowerIsBetter(ms, 16.7, 33.4), 0);
			Draw.rect(x + i, y + H - bh, 1, bh, (c & 0x00FFFFFF) | 0xB0000000);
			avg = avg < 0 ? (float) ms : avg + ((float) ms - avg) * SMOOTH;
			int ly = y + H - (int) Math.min(H, Math.round(avg / full * H));
			line(x + i, ly, smoothY, swoop ? Brand.TEXT : 0xFFFFFFFF);
			smoothY = ly;
		}
		reference(font, x, y, w, 1000.0 / 60 / full, "60", swoop);
		reference(font, x, y, w, 1000.0 / 30 / full, "30", swoop);
	}

	/** FPS over the same frames, smoothed into a line. */
	private static void fps(TextRenderer font, MetricsData m, FrameStats st, int x, int y, int w, boolean swoop) {
		frame(x, y, w, swoop);
		title(font, "FPS", String.format("%.0f avg, %.0f low", st.avgMs > 0 ? 1000 / st.avgMs : 0, st.low1Fps), x, y, w, swoop);
		long[] samples = m.getSamples();
		int n = samples.length;
		int start = m.getStartIndex();
		int count = Math.floorMod(m.getCurrentIndex() - start, n);
		float max = 1;
		int used = 0;
		float s = -1;
		for (int i = 0; i < w && i < scratch.length; i++) {
			int idx = count - w + i;
			float v = idx < 0 ? -1 : (float) FrameStats.fps(samples[(start + idx) % n]);
			if (v > 0) {
				s = s < 0 ? v : s + (v - s) * SMOOTH;
				scratch[i] = s;
				max = Math.max(max, s);
				used++;
			} else {
				scratch[i] = -1;
			}
		}
		if (used == 0) {
			return;
		}
		float top = niceCeiling(max);
		int prev = -1;
		for (int i = 0; i < w && i < scratch.length; i++) {
			if (scratch[i] < 0) {
				prev = -1;
				continue;
			}
			int ly = y + H - Math.round(scratch[i] / top * (H - 1)) - 1;
			int c = DebugScreen.levelColor(Level.higherIsBetter(scratch[i], 60, 30), 0xFFFFFFFF);
			Draw.rect(x + i, ly + 1, 1, y + H - ly - 1, (c & 0x00FFFFFF) | 0x30000000);
			line(x + i, ly, prev, c);
			prev = ly;
		}
		Draw.text(font, Integer.toString(Math.round(top)), x + 2, y + 2, swoop ? Brand.TEXT_MUTED : 0xFFE0E0E0, !swoop);
	}

	/** Used heap (filled line) against allocated heap. */
	private static void memory(TextRenderer font, MemoryHistory mem, int x, int y, int w, boolean swoop) {
		frame(x, y, w, swoop);
		long max = Runtime.getRuntime().maxMemory() / 1048576L;
		float last = mem.count > 0 ? mem.usedAt(mem.count - 1) : 0;
		title(font, "MEMORY", Math.round(last) + " / " + max + " MB", x, y, w, swoop);
		int prev = -1;
		for (int i = 0; i < w; i++) {
			int idx = mem.count - w + i;
			if (idx < 0) {
				continue;
			}
			float used = mem.usedAt(idx);
			float alloc = mem.allocatedAt(idx);
			int uy = y + H - Math.round(used / max * (H - 1)) - 1;
			int ay = y + H - Math.round(alloc / max * (H - 1)) - 1;
			int c = DebugScreen.levelColor(Level.lowerIsBetter(used / max, 0.7, 0.9), 0xFFFFFFFF);
			Draw.rect(x + i, ay, 1, 1, swoop ? 0x60FFFFFF : 0x80FFFFFF);
			Draw.rect(x + i, uy + 1, 1, y + H - uy - 1, (c & 0x00FFFFFF) | 0x40000000);
			line(x + i, uy, prev, c);
			prev = uy;
		}
	}

	/** A one-pixel line segment from the previous column's height to this one's. */
	private static void line(int x, int y, int prevY, int color) {
		if (prevY < 0 || prevY == y) {
			Draw.rect(x, y, 1, 1, color);
			return;
		}
		int top = Math.min(y, prevY);
		int bottom = Math.max(y, prevY);
		Draw.rect(x, top, 1, bottom - top + 1, color);
	}

	private static void reference(TextRenderer font, int x, int y, int w, double frac, String label, boolean swoop) {
		int ry = y + H - (int) Math.round(frac * H);
		for (int i = 0; i < w; i += 3) {
			Draw.rect(x + i, ry, 2, 1, 0x50FFFFFF);
		}
		Draw.text(font, label, x + w - font.getStringWidth(label) - 1, ry - 9, swoop ? Brand.TEXT_MUTED : 0xFFE0E0E0, !swoop);
	}

	private static float niceCeiling(float v) {
		float[] steps = {30, 60, 120, 144, 240, 360, 500, 1000, 2000};
		for (float s : steps) {
			if (v <= s) {
				return s;
			}
		}
		return v;
	}
}
