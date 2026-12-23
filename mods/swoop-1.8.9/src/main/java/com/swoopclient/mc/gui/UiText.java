package com.swoopclient.mc.gui;

import com.swoopclient.mc.core.SwoopCore;
import com.mojang.blaze3d.platform.GlStateManager;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.GL11;

import java.awt.image.BufferedImage;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.ByteBuffer;
import java.util.HashMap;
import java.util.Map;

/**
 * Text in the Swoop style, set in the launcher's typefaces (DM Sans, Epilogue, Pixelify Sans)
 * instead of Minecraft's bitmap font. 1.8.9 to 1.12.2 have no TrueType text, so the glyphs come
 * from atlases baked at build time (tools/font_atlases.py) at the pixel sizes each GUI scale
 * needs: body text lands texel for texel on the screen; headings scale between baked sizes with
 * linear filtering. Nothing is rasterised at run time. Strings with a character the atlas doesn't have (non-Latin names, formatting codes)
 * fall back to Minecraft's font, as do the Pixel and Minecraft styles.
 * <p>
 * {@code y} is the top of a line as Minecraft's font uses it: the baseline sits 7 GUI pixels
 * below it at the default size, so these calls drop in for {@code Draw.text}.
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
		/** The pixel sizes baked for it (tools/font_atlases.py), smallest first. */
		final int[] baked;

		Face(String file, int... baked) {
			this.file = file;
			this.baked = baked;
		}
	}

	private static final Map<String, Atlas> ATLASES = new HashMap<String, Atlas>();

	private UiText() {
	}

	/** Drop-in for {@code Draw.text}: Swoop's body face in the Swoop style, Minecraft's otherwise. */
	public static void text(TextRenderer font, String s, float x, float y, int argb, boolean shadow) {
		if (!Draw.smooth() || !draw(s, x, y, SIZE, face(s), argb)) {
			Draw.text(font, s, x, y, argb, shadow);
		}
	}

	/** As {@link #text}, in {@code face} at the default size (STRONG for buttons). */
	public static void text(TextRenderer font, String s, float x, float y, int argb, Face face) {
		if (!Draw.smooth() || !draw(s, x, y, SIZE, face, argb)) {
			Draw.text(font, s, x, y, argb, false);
		}
	}

	/** Width of {@link #text(TextRenderer, String, float, float, int, Face)}. */
	public static int width(TextRenderer font, String s, Face face) {
		if (Draw.smooth()) {
			float w = width(s, SIZE, face);
			if (w >= 0) {
				return (int) Math.ceil(w);
			}
		}
		return font.getStringWidth(s);
	}

	/** Drop-in for {@code font.getStringWidth}: matches {@link #text}. */
	public static int width(TextRenderer font, String s) {
		if (Draw.smooth()) {
			float w = width(s, SIZE, face(s));
			if (w >= 0) {
				return (int) Math.ceil(w);
			}
		}
		return font.getStringWidth(s);
	}

	/** The face plain text gets: Pixelify for short all-caps labels ("PROFILE"), DM Sans otherwise. */
	static Face face(String s) {
		if (s == null || s.length() < 5 || s.length() > 24) {
			return Face.BODY;
		}
		boolean letters = false;
		for (int i = 0; i < s.length(); i++) {
			char c = s.charAt(i);
			if (Character.isLowerCase(c)) {
				return Face.BODY;
			}
			letters |= Character.isUpperCase(c);
		}
		return letters ? Face.LABEL : Face.BODY;
	}

	/**
	 * Draws {@code s} at (x, y) in {@code face} at {@code size} GUI pixels. False (nothing drawn)
	 * when the face can't be used or a character is missing.
	 */
	public static boolean draw(String s, float x, float y, float size, Face face, int argb) {
		if (s == null || s.isEmpty()) {
			return true;
		}
		if ((argb & 0xFC000000) == 0) {
			argb |= 0xFF000000;
		}
		int c = Draw.fade(argb);
		Atlas a = atlas(face, size);
		if (a == null || !a.covers(s)) {
			return false;
		}
		if ((c >>> 24) < 4) {
			return true;
		}
		float k = a.scale;
		float track = tracking(face) * size * k;
		float px = Math.round(x * k);
		float base = Math.round((y + baseline(size)) * k);
		GlStateManager.enableTexture();
		GlStateManager.bindTexture(a.texture);
		GlStateManager.enableBlend();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ONE_MINUS_SRC_ALPHA);
		GlStateManager.disableAlphaTest();
		GlStateManager.color((c >> 16 & 255) / 255f, (c >> 8 & 255) / 255f, (c & 255) / 255f, (c >>> 24) / 255f);
		GL11.glBegin(GL11.GL_QUADS);
		for (int i = 0; i < s.length(); i++) {
			Glyph g = a.glyphs.get(s.charAt(i));
			if (g.w > 0) {
				float gx = (Math.round(px) + g.ox) / k;
				float gy = (base + g.oy) / k;
				float gw = g.w / k;
				float gh = g.h / k;
				GL11.glTexCoord2f(g.u0, g.v0);
				GL11.glVertex2f(gx, gy);
				GL11.glTexCoord2f(g.u0, g.v1);
				GL11.glVertex2f(gx, gy + gh);
				GL11.glTexCoord2f(g.u1, g.v1);
				GL11.glVertex2f(gx + gw, gy + gh);
				GL11.glTexCoord2f(g.u1, g.v0);
				GL11.glVertex2f(gx + gw, gy);
			}
			px += g.advance + track;
		}
		GL11.glEnd();
		GlStateManager.enableAlphaTest();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		GlStateManager.color(1, 1, 1, 1);
		return true;
	}

	/** Width of {@code s} in GUI pixels, or -1 when it can't be drawn in {@code face}. */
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
			w += a.glyphs.get(s.charAt(i)).advance;
		}
		return w / a.scale + tracking(face) * size * (s.length() - 1);
	}

	/** As {@link #draw}, falling back to Minecraft's font (scaled to about the same size). */
	public static void drawOrVanilla(String s, float x, float y, float size, Face face, int argb) {
		if (!draw(s, x, y, size, face, argb)) {
			float f = size / SIZE;
			GlStateManager.pushMatrix();
			GlStateManager.translate(x, y, 0);
			GlStateManager.scale(f, f, 1);
			Draw.text(MinecraftClient.getInstance().textRenderer, s, 0, 0, argb, false);
			GlStateManager.popMatrix();
		}
	}

	/** As {@link #width(String, float, Face)}, falling back to Minecraft's font. */
	public static float widthOrVanilla(String s, float size, Face face) {
		float w = width(s, size, face);
		return w >= 0 ? w : MinecraftClient.getInstance().textRenderer.getStringWidth(s) * size / SIZE;
	}

	/** Letter spacing in em: headings are set tight (-0.05em), like the site's and launcher's. */
	static float tracking(Face face) {
		return face == Face.HEADING ? -0.05f : 0;
	}

	/** Baseline below the line top, GUI pixels: 7 at the default size, like Minecraft's font. */
	public static float baseline(float size) {
		return size * 7f / SIZE;
	}

	/** The baked atlas for {@code face} nearest {@code size} GUI pixels at the current GUI scale. */
	private static Atlas atlas(Face face, float size) {
		int gui = Math.max(1, Draw.window(MinecraftClient.getInstance()).getScaleFactor());
		float want = size * gui;
		int px = face.baked[face.baked.length - 1];
		for (int b : face.baked) {
			if (b >= want - 0.01f) {
				px = b;
				break;
			}
		}
		String key = face.file + "-" + px;
		Atlas a = ATLASES.get(key);
		if (a == null && !ATLASES.containsKey(key)) {
			a = load(key);
			ATLASES.put(key, a);
		}
		if (a == null) {
			return null;
		}
		a.scale = px / size;
		return a;
	}

	/** Reads assets/swoop/fonts/baked/<key>.png and .txt (glyph metrics) and uploads the image. */
	private static Atlas load(String key) {
		try {
			BufferedImage image = Textures.read("fonts/baked/" + key + ".png");
			InputStream in = UiText.class.getResourceAsStream("/assets/swoop/fonts/baked/" + key + ".txt");
			if (image == null || in == null) {
				return null;
			}
			int w = image.getWidth();
			int h = image.getHeight();
			Map<Character, Glyph> glyphs = new HashMap<Character, Glyph>();
			BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
			try {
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
					g.u0 = g.x / (float) w;
					g.v0 = g.y / (float) h;
					g.u1 = (g.x + g.w) / (float) w;
					g.v1 = (g.y + g.h) / (float) h;
					glyphs.put((char) Integer.parseInt(f[0]), g);
				}
			} finally {
				r.close();
			}
			Atlas a = new Atlas();
			a.glyphs = glyphs;
			a.texture = upload(image.getRGB(0, 0, w, h, null, 0, w), w, h);
			return a;
		} catch (Exception e) {
			SwoopCore.LOGGER.warn("Couldn't load the {} font atlas; using Minecraft's font", key, e);
			return null;
		}
	}

	private static int upload(int[] argb, int w, int h) {
		ByteBuffer buf = BufferUtils.createByteBuffer(w * h * 4);
		for (int p : argb) {
			buf.put((byte) 255).put((byte) 255).put((byte) 255).put((byte) (p >>> 24));
		}
		buf.flip();
		int id = GL11.glGenTextures();
		GlStateManager.bindTexture(id);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, GL11.GL_LINEAR);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, GL11.GL_LINEAR);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_S, GL11.GL_CLAMP);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_T, GL11.GL_CLAMP);
		GL11.glPixelStorei(GL11.GL_UNPACK_ALIGNMENT, 4);
		GL11.glTexImage2D(GL11.GL_TEXTURE_2D, 0, GL11.GL_RGBA, w, h, 0, GL11.GL_RGBA, GL11.GL_UNSIGNED_BYTE, buf);
		return id;
	}

	private static final class Glyph {
		int x;
		int y;
		int w;
		int h;
		int ox;
		int oy;
		float advance;
		float u0;
		float v0;
		float u1;
		float v1;
	}

	private static final class Atlas {
		Map<Character, Glyph> glyphs;
		/** Atlas pixels per GUI pixel. */
		float scale;
		int texture;

		boolean covers(String s) {
			for (int i = 0; i < s.length(); i++) {
				char c = s.charAt(i);
				if (c == '\u00A7' || !glyphs.containsKey(c)) { // formatting codes: Minecraft's font
					return false;
				}
			}
			return true;
		}
	}
}
