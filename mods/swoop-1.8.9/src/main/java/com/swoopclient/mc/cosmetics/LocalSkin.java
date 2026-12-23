package com.swoopclient.mc.cosmetics;

import com.swoopclient.mc.core.SwoopCore;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.DownloadedSkinParser;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.util.Identifier;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;

/**
 * Offline skins: when you play with an offline account, the launcher passes the skin you picked
 * in Swoop's Wardrobe ({@code -Dswoop.localSkin=<png>}, {@code -Dswoop.localSkinSlim=true}).
 * Only you see it: other players' clients still show the default skin.
 */
public final class LocalSkin {
	private LocalSkin() {
	}

	private static final String PATH = System.getProperty("swoop.localSkin");
	private static final boolean SLIM = Boolean.getBoolean("swoop.localSkinSlim");

	private static Identifier id;
	private static boolean failed;

	/** Used by dev tests to show one skin on every player; null otherwise. */
	public static Identifier everyone;
	public static boolean everyoneSlim;

	public static boolean active() {
		return PATH != null && !PATH.isEmpty() && !failed;
	}

	public static boolean slim() {
		return SLIM;
	}

	/** The texture, loaded on first use (render thread); null until it's ready or if it failed. */
	public static Identifier id() {
		if (id != null || failed || !active()) {
			return id;
		}
		try {
			BufferedImage image = ImageIO.read(new File(PATH));
			if (image == null) {
				throw new IllegalArgumentException("not an image");
			}
			// Vanilla's own clean-up: converts 64x32 skins and clears the inner layer's alpha.
			image = new DownloadedSkinParser().parseSkin(image);
			id = register("swoop_local_skin", image);
			SwoopCore.LOGGER.info("Using the offline skin from {}", PATH);
		} catch (Exception e) {
			failed = true;
			SwoopCore.LOGGER.warn("Couldn't load the offline skin " + PATH, e);
		}
		return id;
	}

	public static Identifier register(String name, BufferedImage image) {
		//? if <1.8 {
		/*// 1.7.10's player model maps a 64x32 skin: a 64x64 one keeps its top half, as 1.7.10 does.
		if (image.getHeight() != 32) {
			image = new DownloadedSkinParser().parseSkin(image);
		}
		*///?}
		return MinecraftClient.getInstance().getTextureManager()
				.registerDynamicTexture(name, new NativeImageBackedTexture(image));
	}
}
