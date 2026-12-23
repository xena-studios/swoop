package com.swoopclient.mc.menus;

import com.swoopclient.common.Brand;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.SwoopMark;
import com.swoopclient.mc.gui.UiText;
import com.swoopclient.mc.gui.PixelArt;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.platform.Mc;

/**
 * Swoop's loading screen, drawn over vanilla's loading overlay (startup and resource reloads):
 * near-black with a soft light, the mark and wordmark, and a chunky bar with the reload's progress.
 * The Classic theme keeps vanilla's.
 */
public final class LoadingScreen {
	private LoadingScreen() {
	}

	public static boolean enabled() {
		try {
			return Theme.swoop();
		} catch (Throwable t) {
			return true; // config not readable yet: Swoop's look is the default
		}
	}

	/**
	 * @param back opacity of the whole thing (vanilla's fades)
	 * @param bar opacity of the progress bar
	 * @param progress 0..1
	 */
	public static void draw(float back, float bar, float progress) {
		if (back <= 0.01f) {
			return;
		}
		int w = Mc.guiWidth();
		int h = Mc.guiHeight();
		Draw.pushAlpha(back);
		Draw.rect(0, 0, w, h, Brand.BG);
		Draw.glow(w / 2f, h / 2f, (int) (Math.max(w, h) * 0.9f), Brand.withAlpha(Brand.TEXT, 0.08f));
		int scale = h >= 300 ? 3 : 2;
		int markSize = 16 * scale;
		int wordW = com.swoopclient.common.menus.MenuGeometry.WORD_W * scale;
		int wordH = com.swoopclient.common.menus.MenuGeometry.WORD_H * scale;
		int top = (h - (markSize + 10 + wordH + 22)) / 2;
		if (Draw.smooth()) {
			SwoopMark.draw((w - markSize) / 2f, top, markSize, 0, Brand.TEXT);
			float size = MenuView.wordSize(wordW, wordH);
			float tw = UiText.widthSized("swoop", size, UiText.Face.HEADING);
			float baseline = top + markSize + 10 + wordH - size * 0.21f;
			UiText.drawSized("swoop", (w - tw) / 2f, baseline - UiText.baseline(size), size, UiText.Face.HEADING, Brand.TEXT);
		} else {
			PixelArt.MARK.draw((w - markSize) / 2f, top, markSize / (float) Math.max(1, PixelArt.MARK.width()), 0xFFFFFFFF);
			PixelArt.WORDMARK.draw((w - wordW) / 2f, top + markSize + 10, wordW / (float) Math.max(1, PixelArt.WORDMARK.width()), 0xFFFFFFFF);
		}
		if (bar > 0.01f) {
			Draw.pushAlpha(bar);
			int barW = 96;
			int barX = (w - barW) / 2;
			int barY = top + markSize + 10 + wordH + 16;
			Draw.block(barX, barY, barW, 8, 2, Brand.RAISED, Brand.EDGE);
			int fill = Math.max(3, Math.round((barW - 4) * Math.min(1, progress)));
			Draw.rounded(barX + 2, barY + 2, fill, 2, Brand.ACCENT);
			Draw.popAlpha();
		}
		Draw.popAlpha();
	}
}
