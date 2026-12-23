package com.swoopclient.mc.gui;

import com.swoopclient.mc.core.SwoopCore;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.client.texture.TextureManager;
import net.minecraft.util.Identifier;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Swoop's GUI textures, read straight from the mod jar. 1.8.9's resource manager only knows
 * the "minecraft" namespace, so these are registered as dynamic textures instead.
 */
public final class Textures {
	public static final Tex WORDMARK = new Tex("textures/gui/wordmark.png");
	public static final Tex MARK = new Tex("textures/gui/mark.png");
	/** The smooth mark, for the Swoop theme (drawn with linear filtering). */
	public static final Tex SWOOP = new Tex("textures/gui/swoop.png");
	public static final Tex GLOW = new Tex("textures/gui/glow.png");
	/** Module icons, 16×16 cells; see ModuleIcons. */
	public static final Tex MODULE_ICONS = new Tex("textures/gui/module_icons.png");

	private Textures() {
	}

	public static BufferedImage read(String path) {
		try (InputStream in = Textures.class.getResourceAsStream("/assets/swoop/" + path)) {
			return in == null ? null : ImageIO.read(in);
		} catch (Exception e) {
			SwoopCore.LOGGER.warn("Could not read {}", path, e);
			return null;
		}
	}

	public static final class Tex {
		private static final Map<String, Identifier> LOADED = new HashMap<>();
		private final String path;
		public int width;
		public int height;

		Tex(String path) {
			this.path = path;
		}

		/** Binds the texture; false if it couldn't be loaded. */
		public boolean bind(TextureManager textures) {
			Identifier id = LOADED.get(path);
			if (id == null) {
				BufferedImage image = read(path);
				if (image == null) {
					return false;
				}
				width = image.getWidth();
				height = image.getHeight();
				id = textures.registerDynamicTexture("swoop_" + path.replaceAll("[^a-z0-9]", "_"), new NativeImageBackedTexture(image));
				LOADED.put(path, id);
			}
			textures.bindTexture(id);
			return true;
		}

		public boolean bind() {
			return bind(MinecraftClient.getInstance().getTextureManager());
		}
	}
}
