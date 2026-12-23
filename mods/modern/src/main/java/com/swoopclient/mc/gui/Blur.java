package com.swoopclient.mc.gui;

import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;

/**
 * The world blurred behind Swoop's in-game menus (edit mode and the panel), with the game's
 * own menu blur: on 26.x vanilla's {@code blurBeforeThisStratum}, at the strength the player
 * chose in Accessibility ("Menu Background Blur"; 0 turns it off). Only in the Swoop theme with
 * Interface → "Blur the world behind menus" on. 1.20.1 has no menu blur (it arrived in 1.20.5),
 * so there the world is only dimmed; vanilla's old post shader turned the world black on it.
 * Spec: docs/rshift-menu.md.
 */
public final class Blur {
	/** A screen that wants the world blurred behind it. */
	public interface Wanted {
	}

	private Blur() {
	}

	/** Whether the current screen should have the world blurred behind it. */
	public static boolean wanted() {
		Minecraft client = Mc.client();
		return client.level != null && Mc.screen() instanceof Wanted && Theme.swoop() && Interface.blur();
	}

	/** Whether the world is blurred this frame (screens dim less over a blurred world). */
	public static boolean active() {
		//? if >=1.21.2 {
		return wanted() && Mc.client().options.getMenuBackgroundBlurriness() >= 1;
		//?} else {
		/*return false;
		*///?}
	}

	/**
	 * From a {@link Wanted} screen's background, before it draws anything: everything drawn
	 * before this point of the frame (the world, the HUD) is blurred.
	 */
	public static void behind() {
		if (active() && Gfx.active()) {
			try {
				Gfx.blurBelow();
			} catch (IllegalStateException alreadyBlurred) {
				// Something else blurred this frame already: once is enough.
			}
		}
	}
}
