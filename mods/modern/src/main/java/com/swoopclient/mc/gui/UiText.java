package com.swoopclient.mc.gui;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.platform.DynamicTextures;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Text in the Swoop style, set in the launcher's typefaces (DM Sans, Epilogue, Pixelify Sans)
 * instead of Minecraft's font. The glyphs come from atlases baked at build time
 * (mods/swoop-1.8.9/tools/font_atlases.py; the 1.8.9 tree draws the same ones) at the pixel
 * sizes each GUI scale needs, so body text lands texel for texel on the screen; headings scale
 * between baked sizes. Nothing is rasterised at run time. The game's own TrueType fonts would
 * need a resource pack to reach it, which Swoop Core doesn't add.
 * <p>
 * Strings with a character the atlas doesn't have (non-Latin names, formatting codes) fall back
 * to the game's font, as do the Pixel and Minecraft styles. {@code y} is the top of a line as
 * Minecraft's font uses it, so these calls drop in for {@code Draw.text} and {@code Draw.width}.
 */
public final class UiText {
	/** The default size (em, GUI pixels): its capitals are about as tall as Minecraft's. */
	public static final float SIZE = 9f;

	public enum Face {
		/** DM Sans Medium: body text. */
		BODY("body", 9, 18, 27, 36),
		/** DM Sans SemiBold: buttons, card titles. */
		STRONG("strong", 9, 18, 27, 36),
		/** Epilogue ExtraBold: headings and the wordmark. */
		HEADING("heading", 13, 26, 39, 52, 80, 120),
		/** Pixelify Sans: small uppercase labels and kickers only. */
		LABEL("label", 9, 18, 27, 36);

		final String file;
		final int[] baked;

		Face(String file, int... baked) {
			this.file = file;
			this.baked = baked;
		}
	}

	/** By face and baked size (see {@link Face#baked}); null until asked for. */
	private static final Atlas[][] ATLASES = new Atlas[Face.values().length][];
	/** Stands for an atlas that couldn't be loaded. */
	private static final Atlas MISSING = new Atlas();

	private UiText() {
	}

	/** Drop-in for {@code Draw.text}: Swoop's body face in the Swoop style, the game's font otherwise. */
	public static void text(String s, float x, float y, int argb, boolean shadow) {
		if (!Draw.smooth() || !draw(s, x, y, SIZE, face(s), argb)) {
			Draw.text(s, x, y, argb, shadow);
		}
	}

	/** As {@link #text}, in {@code face} at the default size (STRONG for buttons and names). */
	public static void text(String s, float x, float y, int argb, Face face) {
		if (!Draw.smooth() || !draw(s, x, y, SIZE, face, argb)) {
			Draw.text(s, x, y, argb, false);
		}
	}

	/** Drop-in for {@code Draw.width}: matches {@link #text}. */
	public static int width(String s) {
		return width(s, face(s));
	}

	/** Width of {@link #text(String, float, float, int, Face)}. */
	public static int width(String s, Face face) {
		if (Draw.smooth()) {
			float w = width(s, SIZE, face);
			if (w >= 0) {
				return (int) Math.ceil(w);
			}
		}
		return Draw.width(s);
	}

	/** {@code s} at {@code size} GUI pixels in {@code face}, or the game's font (scaled) when it can't be. */
	public static void drawSized(String s, float x, float y, float size, Face face, int argb) {
		if (!Draw.smooth() || !draw(s, x, y, size, face, argb)) {
			float k = size / SIZE;
			Draw.push();
			Draw.translate(x, y);
			Draw.scale(k, k);
			Draw.text(s, 0, 0, argb, false);
			Draw.pop();
		}
	}

	/** Width of {@link #drawSized}. */
	public static float widthSized(String s, float size, Face face) {
		float w = Draw.smooth() ? width(s, size, face) : -1;
		return w >= 0 ? w : Draw.width(s) * size / SIZE;
	}

	/** Baseline below the line top, GUI pixels: 7 at the default size, like Minecraft's font. */
	public static float baseline(float size) {
		return size * 7f / SIZE;
	}

	/** Letter spacing in em: headings are set tight (-0.05em), like the site's and launcher's. */
	static float tracking(Face face) {
		return face == Face.HEADING ? -0.05f : 0;
	}

	/** Draws {@code s}; false (nothing drawn) when the atlas is missing or lacks a character. */
	public static boolean draw(String s, float x, float y, float size, Face face, int argb) {
		if (s == null || s.isEmpty()) {
			return true;
		}
		Atlas a = atlas(face, size);
		if (a == null || !a.covers(s)) {
			return false;
		}
		if ((argb & 0xFC000000) == 0) {
			argb |= 0xFF000000;
		}
		int c = Draw.fade(argb);
		if ((c >>> 24) < 4) {
			return true;
		}
		float k = a.scale;
		float track = tracking(face) * size * k;
		// Work in atlas pixels: with body text at the GUI scale those are screen pixels.
		Gfx.push();
		Gfx.scale(1 / k, 1 / k);
		int px = Math.round(x * k);
		int base = Math.round((y + baseline(size)) * k);
		float pen = 0;
		for (int i = 0; i < s.length(); i++) {
			Glyph g = a.glyph(s.charAt(i));
			if (g.w > 0) {
				Gfx.texture(a.path, px + Math.round(pen) + g.ox, base + g.oy, g.w, g.h, g.x, g.y, g.w, g.h, a.w, a.h, c);
			}
			pen += g.advance + track;
		}
		Gfx.pop();
		return true;
	}

	/** Width in GUI pixels, or -1 when {@code s} can't be drawn in {@code face}. */
	public static float width(String s, float size, Face face) {
		if (s == null || s.isEmpty()) {
			return 0;
		}
		Atlas a = atlas(face, size);
		if (a == null || !a.covers(s)) {
			return -1;
		}
		float w = 0;
		for (int i = 0; i < s.length(); i++) {
			w += a.glyph(s.charAt(i)).advance;
		}
		return w / a.scale + tracking(face) * size * (s.length() - 1);
	}

	/** The face plain text gets: Pixelify for all-caps labels ("PROFILE"), DM Sans otherwise. */
	static Face face(String s) {
		if (s == null || s.length() < 5 || s.length() > 24) {
			return Face.BODY;
		}
		boolean letters = false;
		for (int i = 0; i < s.length(); i++) {
			char ch = s.charAt(i);
			if (Character.isLowerCase(ch)) {
				return Face.BODY;
			}
			letters |= Character.isUpperCase(ch);
		}
		return letters ? Face.LABEL : Face.BODY;
	}

	private static Atlas atlas(Face face, float size) {
		int gui = Math.max(1, (int) Math.round(Mc.guiScale()));
		float want = size * gui;
		int i = 0;
		while (i < face.baked.length - 1 && face.baked[i] < want - 0.01f) {
			i++;
		}
		int px = face.baked[i];
		Atlas[] sizes = ATLASES[face.ordinal()];
		if (sizes == null) {
			sizes = ATLASES[face.ordinal()] = new Atlas[face.baked.length];
		}
		Atlas a = sizes[i];
		if (a == null) {
			a = load(face.file + "-" + px, px != Math.round(want));
			sizes[i] = a == null ? MISSING : a;
		}
		if (a == null || a == MISSING) {
			return null;
		}
		a.scale = px / size;
		return a;
	}

	private static Atlas load(String key, boolean smooth) {
		try (InputStream png = UiText.class.getResourceAsStream("/assets/swoop/fonts/baked/" + key + ".png");
				InputStream txt = UiText.class.getResourceAsStream("/assets/swoop/fonts/baked/" + key + ".txt")) {
			BufferedImage image = png == null ? null : ImageIO.read(png);
			if (image == null || txt == null) {
				return null;
			}
			Atlas a = new Atlas();
			a.w = image.getWidth();
			a.h = image.getHeight();
			BufferedReader r = new BufferedReader(new InputStreamReader(txt, StandardCharsets.UTF_8));
			String line;
			while ((line = r.readLine()) != null) {
				String[] f = line.trim().split(" ");
				if (f.length < 8) {
					continue;
				}
				Glyph g = new Glyph();
				g.x = Integer.parseInt(f[1]);
				g.y = Integer.parseInt(f[2]);
				g.w = Integer.parseInt(f[3]);
				g.h = Integer.parseInt(f[4]);
				g.ox = Integer.parseInt(f[5]);
				g.oy = Integer.parseInt(f[6]);
				g.advance = Float.parseFloat(f[7]);
				a.put((char) Integer.parseInt(f[0]), g);
			}
			// Atlases drawn at their own size stay sharp; scaled ones are filtered.
			a.path = DynamicTextures.upload("font-" + key, image.getRGB(0, 0, a.w, a.h, null, 0, a.w), a.w, a.h, smooth);
			return a;
		} catch (Exception e) {
			SwoopCore.LOG.warn("Couldn't load the {} font atlas; using the game's font", key, e);
			return null;
		}
	}

	private static final class Glyph {
		int x;
		int y;
		int w;
		int h;
		int ox;
		int oy;
		float advance;
	}

	private static final class Atlas {
		/** Latin characters, nearly all of the text, by their code; the rest in a map. */
		private final Glyph[] latin = new Glyph[0x180];
		private final Map<Character, Glyph> others = new HashMap<Character, Glyph>();
		String path;
		int w;
		int h;
		/** Atlas pixels per GUI pixel, for the size last asked for. */
		float scale;

		Glyph glyph(char c) {
			return c < latin.length ? latin[c] : others.get(c);
		}

		void put(char c, Glyph g) {
			if (c < latin.length) {
				latin[c] = g;
			} else {
				others.put(c, g);
			}
		}

		boolean covers(String s) {
			for (int i = 0; i < s.length(); i++) {
				char c = s.charAt(i);
				if (c == '§' || glyph(c) == null) {
					return false;
				}
			}
			return true;
		}
	}
}
