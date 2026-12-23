package com.swoopclient.mc.tweaks;

import com.mojang.blaze3d.platform.NativeImage;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.platform.Mc;
//? if >=1.15 {
import net.minecraft.client.renderer.texture.OverlayTexture;
//?}

/**
 * Hit colour: the tint on players and mobs when they're hurt lives in the game's 16x16 overlay
 * texture (top half). Swoop rewrites that half when the colour changes, so it applies at once.
 */
public final class HitColour {
	/** Every version: 1.15+ through the overlay texture, 1.14 through the GL tint ({@code HitColourGlMixin}). */
	public static final boolean SUPPORTED = true;

	/** Vanilla's hurt tint, ARGB. */
	public static final int VANILLA = 0xB3FF0000;
	private static int applied = VANILLA;
	private static boolean failed;

	private HitColour() {
	}

	/** The overlay texture, as Swoop's mixin extends it. */
	public interface Target {
		void swoop$write(NativeImage pixels);
	}

	/** The colour the overlay should have now. */
	public static int wanted() {
		return Tweaks.hitColor != null && Tweaks.hitColor.isActive() ? Tweaks.hitColorValue.get() : VANILLA;
	}

	/** 1.14: one channel of the hurt tint vanilla puts in its GL colour buffer (0 red ... 3 the mix). */
	public static float glChannel(int channel, float vanilla) {
		int c = wanted();
		if (c == VANILLA) {
			return vanilla;
		}
		switch (channel) {
			case 0:
				return (c >> 16 & 255) / 255.0F;
			case 1:
				return (c >> 8 & 255) / 255.0F;
			case 2:
				return (c & 255) / 255.0F;
			default:
				// The overlay texture keeps 1 - mix in its alpha (vanilla's 0xB3 is a 0.3 mix).
				return 1.0F - (c >>> 24) / 255.0F;
		}
	}

	/** Every tick: rewrite the overlay if the colour changed. */
	static void apply() {
		//? if <1.15 {
		/*if (true) {
			return; // 1.14 reads the colour as it draws (glChannel)
		}
		*///?}
		int want = wanted();
		if (want == applied || failed || Mc.client().gameRenderer == null) {
			return;
		}
		try {
			//? if >=1.15 {
			OverlayTexture overlay = Mc.client().gameRenderer.overlayTexture();
			//?} else {
			/*Object overlay = null;
			*///?}
			NativeImage pixels = new NativeImage(16, 16, false);
			try {
				for (int y = 0; y < 16; y++) {
					for (int x = 0; x < 16; x++) {
						int c = y < 8 ? want : ((int) ((1.0F - x / 15.0F * 0.75F) * 255.0F)) << 24 | 0xFFFFFF;
						//? if >=1.21.2 {
						pixels.setPixel(x, y, c);
						//?} else {
						/*pixels.setPixelRGBA(x, y, (c & 0xFF00FF00) | (c >> 16 & 0xFF) | (c & 0xFF) << 16);
						*///?}
					}
				}
				((Target) (Object) overlay).swoop$write(pixels);
			} finally {
				pixels.close();
			}
			applied = want;
		} catch (Throwable t) {
			failed = true;
			SwoopCore.LOG.warn("Swoop: could not change the hit colour", t);
		}
	}
}
