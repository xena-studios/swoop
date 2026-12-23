package com.swoopclient.mc.gui;

import com.mojang.blaze3d.platform.GlStateManager;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.GL11;

import java.nio.ByteBuffer;
import java.util.HashMap;
import java.util.Map;

/**
 * Anti-aliased discs for {@link Draw#round}: one texture per corner radius in screen pixels, a
 * disc exactly {@code 2r} pixels across, so a corner maps texel for texel onto the screen.
 */
final class Corners {
	private static final Map<Integer, Integer> TEXTURES = new HashMap<Integer, Integer>();

	private Corners() {
	}

	static int texture(int r) {
		Integer id = TEXTURES.get(r);
		if (id == null) {
			id = make(r);
			TEXTURES.put(r, id);
		}
		return id;
	}

	private static int make(int r) {
		int n = 2 * r;
		ByteBuffer buf = BufferUtils.createByteBuffer(n * n * 4);
		int s = 4; // 4x4 samples per pixel
		for (int y = 0; y < n; y++) {
			for (int x = 0; x < n; x++) {
				int hits = 0;
				for (int sy = 0; sy < s; sy++) {
					for (int sx = 0; sx < s; sx++) {
						double dx = x + (sx + 0.5) / s - r;
						double dy = y + (sy + 0.5) / s - r;
						if (dx * dx + dy * dy <= (double) r * r) {
							hits++;
						}
					}
				}
				buf.put((byte) 255).put((byte) 255).put((byte) 255).put((byte) Math.round(255f * hits / (s * s)));
			}
		}
		buf.flip();
		int id = GL11.glGenTextures();
		GlStateManager.bindTexture(id);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, GL11.GL_LINEAR);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, GL11.GL_LINEAR);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_S, GL11.GL_CLAMP);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_WRAP_T, GL11.GL_CLAMP);
		GL11.glPixelStorei(GL11.GL_UNPACK_ALIGNMENT, 4);
		GL11.glTexImage2D(GL11.GL_TEXTURE_2D, 0, GL11.GL_RGBA, n, n, 0, GL11.GL_RGBA, GL11.GL_UNSIGNED_BYTE, buf);
		return id;
	}
}
