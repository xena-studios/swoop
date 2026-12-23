package com.swoopclient.mc.gui;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.platform.DynamicTextures;
import com.swoopclient.mc.platform.Gfx;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.InputStream;

/**
 * The smooth bird (the Swoop style's mark): textures/gui/swoop.png, made from
 * assets/brand/swoop by tools/brand_textures.py, uploaded once with linear filtering.
 */
public final class SwoopMark {
	private static String path;
	private static boolean tried;
	private static int size;

	private SwoopMark() {
	}

	/**
	 * The mark {@code px} GUI pixels square at (x, y), turned {@code angle} radians clockwise
	 * about its centre, in {@code argb}. Falls back to the pixel mark, level, if the picture is missing.
	 */
	public static void draw(float x, float y, float px, double angle, int argb) {
		if (!load()) {
			PixelArt.MARK.draw(x, y, px / Math.max(1, PixelArt.MARK.width()), argb);
			return;
		}
		Draw.push();
		Draw.translate(x + px / 2f, y + px / 2f);
		if (angle != 0) {
			Gfx.rotate((float) angle);
		}
		Draw.scale(px / size, px / size);
		Gfx.texture(path, -size / 2, -size / 2, size, size, size, size, Draw.fade(argb));
		Draw.pop();
	}

	private static boolean load() {
		if (!tried) {
			tried = true;
			try (InputStream in = SwoopMark.class.getResourceAsStream("/assets/swoop/textures/gui/swoop.png")) {
				BufferedImage img = in == null ? null : ImageIO.read(in);
				if (img != null) {
					size = img.getWidth();
					int[] argb = img.getRGB(0, 0, size, img.getHeight(), null, 0, size);
					path = DynamicTextures.upload("swoop-mark", argb, size, img.getHeight(), true);
				}
			} catch (Exception e) {
				SwoopCore.LOG.warn("Could not read the mark", e);
			}
		}
		return path != null;
	}
}
