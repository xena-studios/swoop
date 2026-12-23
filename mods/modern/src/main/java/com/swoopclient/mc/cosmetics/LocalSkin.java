package com.swoopclient.mc.cosmetics;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.platform.DynamicTextures;
import com.swoopclient.mc.platform.Mc;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;

/**
 * Offline skins (as on 1.8.9): when you play with an offline account, the launcher passes the
 * skin you picked in Swoop's Wardrobe ({@code -Dswoop.localSkin=<png>},
 * {@code -Dswoop.localSkinSlim=true}). Only you see it, on your own player (third person, the
 * inventory, your arm): other players keep their skins, and their clients show you with the default one.
 */
public final class LocalSkin {
	private LocalSkin() {
	}

	private static final String PATH = System.getProperty("swoop.localSkin");
	private static final boolean SLIM = Boolean.getBoolean("swoop.localSkinSlim");
	private static final String NAME = "local_skin";

	private static BufferedImage image;
	private static String texture;
	private static boolean failed;

	public static boolean active() {
		return PATH != null && !PATH.isEmpty() && !failed;
	}

	public static boolean slim() {
		return SLIM;
	}

	/** The texture ({@code swoop:dynamic/local_skin}), loaded on first use (render thread); null until ready or if it failed. */
	public static String texture() {
		if (texture != null || !active()) {
			return texture;
		}
		try {
			BufferedImage img = ImageIO.read(new File(PATH));
			if (img == null) {
				throw new IllegalArgumentException("not an image");
			}
			if (img.getWidth() != 64 || img.getHeight() != 64) {
				// The Wardrobe saves every skin as 64×64 (older 64×32 ones are converted there).
				throw new IllegalArgumentException("not 64×64 (" + img.getWidth() + "×" + img.getHeight() + ")");
			}
			int[] argb = img.getRGB(0, 0, 64, 64, null, 0, 64);
			DynamicTextures.upload(NAME, argb, 64, 64, false);
			image = img;
			texture = Mc.id("dynamic/" + NAME).toString();
			SwoopCore.LOG.info("Swoop: using the offline skin from {}{}", PATH, SLIM ? " (slim)" : "");
		} catch (Throwable e) {
			failed = true;
			SwoopCore.LOG.warn("Swoop: couldn't load the offline skin {}", PATH, e);
		}
		return texture;
	}

	/** The skin's pixels when {@code texture} is the offline skin (for 3D layers), else null. */
	public static BufferedImage image(String texture) {
		return texture != null && texture.equals(LocalSkin.texture) ? image : null;
	}

	/** Whether this entity is you (the offline skin goes on nobody else). */
	public static boolean isLocalPlayer(Object entity) {
		return entity != null && entity == Mc.client().player;
	}
}
