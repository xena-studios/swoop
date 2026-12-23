package com.swoopclient.mc.gui;

import com.swoopclient.mc.core.SwoopCore;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Swoop's pixel art (the mark, the wordmark), read from the mod jar and drawn as runs of
 * filled pixels. No textures: it works the same on every Minecraft version and needs no
 * resource loader, and pixel art scales crisply at whole-number sizes.
 */
public final class PixelArt {
	public static final PixelArt MARK = new PixelArt("textures/gui/mark.png");
	public static final PixelArt WORDMARK = new PixelArt("textures/gui/wordmark.png");

	private final String path;
	private boolean loaded;
	private int width;
	private int height;
	/** Runs of same-coloured pixels: x, y, length, argb. */
	private int[] runs = new int[0];

	private PixelArt(String path) {
		this.path = path;
	}

	public int width() {
		load();
		return width;
	}

	public int height() {
		load();
		return height;
	}

	/** Draw with the top-left at (x, y), each source pixel {@code scale} GUI pixels square. */
	public void draw(float x, float y, float scale, int tint) {
		load();
		if (runs.length == 0) {
			return;
		}
		Draw.push();
		Draw.translate(x, y);
		Draw.scale(scale, scale);
		for (int i = 0; i < runs.length; i += 4) {
			Draw.rect(runs[i], runs[i + 1], runs[i + 2], 1, tinted(runs[i + 3], tint));
		}
		Draw.pop();
	}

	private static int tinted(int argb, int tint) {
		if (tint == 0xFFFFFFFF) {
			return argb;
		}
		int a = (argb >>> 24) * (tint >>> 24) / 255;
		int r = (argb >> 16 & 255) * (tint >> 16 & 255) / 255;
		int g = (argb >> 8 & 255) * (tint >> 8 & 255) / 255;
		int b = (argb & 255) * (tint & 255) / 255;
		return a << 24 | r << 16 | g << 8 | b;
	}

	/** The largest k such that the image is made of k×k blocks of one colour. */
	private static int blockSize(BufferedImage image) {
		for (int k = 16; k > 1; k--) {
			if (image.getWidth() % k != 0 || image.getHeight() % k != 0) {
				continue;
			}
			boolean ok = true;
			for (int y = 0; y < image.getHeight() && ok; y++) {
				for (int x = 0; x < image.getWidth(); x++) {
					if (image.getRGB(x, y) != image.getRGB(x - x % k, y - y % k)) {
						ok = false;
						break;
					}
				}
			}
			if (ok) {
				return k;
			}
		}
		return 1;
	}

	private void load() {
		if (loaded) {
			return;
		}
		loaded = true;
		try (InputStream in = PixelArt.class.getResourceAsStream("/assets/swoop/" + path)) {
			BufferedImage image = in == null ? null : ImageIO.read(in);
			if (image == null) {
				return;
			}
			// The PNGs are pixel art scaled up by a whole number; work at the native grid.
			int k = blockSize(image);
			width = image.getWidth() / k;
			height = image.getHeight() / k;
			BufferedImage src = image;
			image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
			for (int yy = 0; yy < height; yy++) {
				for (int xx = 0; xx < width; xx++) {
					image.setRGB(xx, yy, src.getRGB(xx * k, yy * k));
				}
			}
			List<Integer> out = new ArrayList<Integer>();
			for (int y = 0; y < height; y++) {
				int x = 0;
				while (x < width) {
					int c = image.getRGB(x, y);
					int start = x;
					while (x < width && image.getRGB(x, y) == c) {
						x++;
					}
					if ((c >>> 24) != 0) {
						out.add(start);
						out.add(y);
						out.add(x - start);
						out.add(c);
					}
				}
			}
			runs = new int[out.size()];
			for (int i = 0; i < runs.length; i++) {
				runs[i] = out.get(i);
			}
		} catch (Exception e) {
			SwoopCore.LOG.warn("Could not read {}", path, e);
		}
	}
}
