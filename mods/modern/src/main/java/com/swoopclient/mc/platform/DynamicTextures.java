package com.swoopclient.mc.platform;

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

/**
 * Textures made at run time from ARGB pixels, under {@code swoop:dynamic/<name>}, drawn with
 * {@link Gfx#texture}. Every version difference of texture upload lives here (Swoop Core: the
 * Swoop style's rounded corners; the full mod's pictures go through it too).
 */
public final class DynamicTextures {
	private DynamicTextures() {
	}

	/** Upload ARGB pixels as {@code swoop:dynamic/<name>} (replacing any earlier one); returns the texture path. Render thread. */
	public static String upload(String name, int[] argb, int w, int h) {
		return upload(name, argb, w, h, true);
	}

	/** {@code smooth} false keeps pixels sharp when scaled (skins). */
	public static String upload(String name, int[] argb, int w, int h, boolean smooth) {
		String path = "dynamic/" + name;
		NativeImage img = new NativeImage(w, h, false);
		for (int y = 0; y < h; y++) {
			for (int x = 0; x < w; x++) {
				int c = argb[y * w + x];
				//? if >=1.21.2 {
				img.setPixel(x, y, c);
				//?} else {
				/*img.setPixelRGBA(x, y, (c & 0xFF00FF00) | (c >> 16 & 0xFF) | (c & 0xFF) << 16);
				*///?}
			}
		}
		//? if >=26.4 {
		try {
			TextureResources tex = TextureResources.from2dImage(() -> "swoop " + name, img,
					RenderSystem.getSamplerCache().getClampToEdge(smooth ? FilterMode.LINEAR : FilterMode.NEAREST));
			Mc.client().getTextureManager().registerProvider(Mc.id(path), new ExternalTextureProvider(tex));
		} finally {
			img.close();
		}
		//?} else if >=1.21.11 {
		/*final FilterMode filter = smooth ? FilterMode.LINEAR : FilterMode.NEAREST;
		DynamicTexture tex = new DynamicTexture(() -> "swoop " + name, img) {
			{
				sampler = RenderSystem.getSamplerCache().getClampToEdge(filter);
			}
		};
		Mc.client().getTextureManager().register(Mc.id(path), tex);
		*///?} else if >=1.21.5 {
		/*DynamicTexture tex = new DynamicTexture(() -> "swoop " + name, img);
		tex.setFilter(smooth, false);
		Mc.client().getTextureManager().register(Mc.id(path), tex);
		*///?} else if >=1.15 && <1.16 {
		/*DynamicTexture tex = new DynamicTexture(img);
		tex.setFilter(smooth, false);
		register(Mc.id(path), tex);
		*///?} else {
		/*DynamicTexture tex = new DynamicTexture(img);
		tex.setFilter(smooth, false);
		Mc.client().getTextureManager().register(Mc.id(path), tex);
		*///?}
		return path;
	}

	/** Frees {@code swoop:dynamic/<name>} (render thread). */
	public static void release(String name) {
		Mc.client().getTextureManager().release(Mc.id("dynamic/" + name));
	}

	//? if >=1.15 && <1.16 {
	/*/^*
	 * The 1.15.2 jar also runs on 1.15 and 1.15.1, where {@code register} returns a boolean (a
	 * different method to the JVM): there it's found by its parameters.
	 ^/
	private static void register(net.minecraft.resources.ResourceLocation id, net.minecraft.client.renderer.texture.AbstractTexture tex) {
		net.minecraft.client.renderer.texture.TextureManager manager = Mc.client().getTextureManager();
		try {
			manager.register(id, tex);
		} catch (NoSuchMethodError e) {
			for (java.lang.reflect.Method m : manager.getClass().getMethods()) {
				Class<?>[] p = m.getParameterTypes();
				if (p.length == 2 && p[0] == net.minecraft.resources.ResourceLocation.class
						&& p[1] == net.minecraft.client.renderer.texture.AbstractTexture.class && m.getReturnType() == boolean.class) {
					try {
						m.invoke(manager, id, tex);
					} catch (ReflectiveOperationException e2) {
						throw new IllegalStateException(e2);
					}
					return;
				}
			}
			throw e;
		}
	}
	*///?}
}
