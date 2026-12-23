package com.swoopclient.mc.menus;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.platform.DynamicTextures;
import com.swoopclient.mc.platform.Mc;
import com.mojang.blaze3d.platform.NativeImage;
//? if >=26.4 {
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.renderpearl.api.textures.FilterMode;
import net.minecraft.client.renderer.texture.ExternalTextureProvider;
import net.minecraft.client.renderer.texture.TextureResources;
//?} else if >=1.21.2 {
/*import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.client.renderer.texture.DynamicTexture;
//? if >=26.3 {
import com.mojang.renderpearl.api.textures.FilterMode;
//?} else if >=1.21.5 {
/^import com.mojang.blaze3d.textures.FilterMode;
^///?}
*///?} else {
/*import net.minecraft.client.renderer.texture.DynamicTexture;
*///?}

import java.util.function.Consumer;

/**
 * Pictures made at run time (menu backgrounds, the last-world capture) as textures under
 * {@code swoop:dynamic/<name>}, drawn with {@link com.swoopclient.mc.platform.Gfx#texture}.
 * Every version difference of texture upload and framebuffer readback lives here.
 */
public final class Pictures {
	private Pictures() {
	}

	/** Upload ARGB pixels as {@code swoop:dynamic/<name>} (replacing any earlier one); returns the texture path. Render thread. */
	public static String upload(String name, int[] argb, int w, int h) {
		return DynamicTextures.upload(name, argb, w, h, true);
	}

	/** {@code smooth} false keeps pixels sharp when scaled (skins). */
	public static String upload(String name, int[] argb, int w, int h, boolean smooth) {
		return DynamicTextures.upload(name, argb, w, h, smooth);
	}

	/**
	 * The game's frame as it is now, shrunk {@code shrink} times by averaging, as ARGB pixels:
	 * {w, h, pixels...} passed to {@code done} (maybe later, on the render thread).
	 */
	public static void captureFrame(int shrink, Consumer<int[]> done) {
		//? if >=1.21.5 {
		net.minecraft.client.Screenshot.takeScreenshot(Mc.mainTarget(), img -> {
			try {
				done.accept(shrink(img, shrink));
			} finally {
				img.close();
			}
		});
		//?} else if <1.16 {
		/*NativeImage img = net.minecraft.client.Screenshot.takeScreenshot(Mc.window().getWidth(), Mc.window().getHeight(), Mc.client().getMainRenderTarget());
		try {
			done.accept(shrink(img, shrink));
		} finally {
			img.close();
		}
		*///?} else if <1.18 {
		/*// What takeScreenshot does (its arguments differ between 1.16, 1.17 and 1.17.1).
		com.mojang.blaze3d.pipeline.RenderTarget target = Mc.client().getMainRenderTarget();
		NativeImage img = new NativeImage(target.width, target.height, false);
		try {
			com.mojang.blaze3d.systems.RenderSystem.bindTexture(target.getColorTextureId());
		} catch (NoSuchMethodError e) {
			img.close(); // 1.16 and 1.16.1 (the 1.16.5 jar): no getter for the frame's texture; no capture there
			return;
		}
		img.downloadTexture(0, true);
		img.flipY();
		try {
			done.accept(shrink(img, shrink));
		} finally {
			img.close();
		}
		*///?} else {
		/*NativeImage img = net.minecraft.client.Screenshot.takeScreenshot(Mc.client().getMainRenderTarget());
		try {
			done.accept(shrink(img, shrink));
		} finally {
			img.close();
		}
		*///?}
	}

	private static int[] shrink(NativeImage img, int k) {
		int fw = img.getWidth();
		int fh = img.getHeight();
		int sw = Math.max(1, fw / k);
		int sh = Math.max(1, fh / k);
		int[] out = new int[2 + sw * sh];
		out[0] = sw;
		out[1] = sh;
		for (int y = 0; y < sh; y++) {
			for (int x = 0; x < sw; x++) {
				int r = 0;
				int g = 0;
				int b = 0;
				int n = 0;
				for (int dy = 0; dy < k; dy += 2) {
					for (int dx = 0; dx < k; dx += 2) {
						int px = Math.min(fw - 1, x * k + dx);
						int py = Math.min(fh - 1, y * k + dy);
						//? if >=1.21.2 {
						int p = img.getPixel(px, py);
						//?} else {
						/*int abgr = img.getPixelRGBA(px, py);
						int p = (abgr & 0xFF00FF00) | (abgr >> 16 & 0xFF) | (abgr & 0xFF) << 16;
						*///?}
						r += p >> 16 & 255;
						g += p >> 8 & 255;
						b += p & 255;
						n++;
					}
				}
				out[2 + y * sw + x] = 0xFF000000 | (r / n) << 16 | (g / n) << 8 | (b / n);
			}
		}
		return out;
	}

	static void warn(String what, Throwable t) {
		SwoopCore.LOG.debug("Swoop: {}", what, t);
	}
}
