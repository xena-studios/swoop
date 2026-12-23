package com.swoopclient.mc.platform;

import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.sounds.SoundEvents;

/** UI sounds. */
public final class Sounds {
	private Sounds() {
	}

	/** The vanilla button click. */
	public static void click() {
		try {
			//? if >=26.4 {
			Mc.client().getSoundManager().play(SimpleSoundInstance.forUI(SoundEvents.UI_BUTTON_CLICK, 1.0F, 0.25F));
			//?} else {
			/*Mc.client().getSoundManager().play(SimpleSoundInstance.forUI(SoundEvents.UI_BUTTON_CLICK, 1.0F));
			*///?}
		} catch (Throwable ignored) {
			// Sound is a nicety.
		}
	}
}
