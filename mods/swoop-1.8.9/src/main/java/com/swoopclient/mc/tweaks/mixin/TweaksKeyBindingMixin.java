package com.swoopclient.mc.tweaks.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.option.KeyBinding;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Sees every key and mouse button event the game hands its key bindings, so Swoop's own keys
 * (zoom) can be mouse buttons too: LWJGL 2 only polls the first few buttons, but the game
 * passes every button's events through here as code {@code button - 100}.
 */
@Mixin(KeyBinding.class)
public abstract class TweaksKeyBindingMixin {
	@Inject(method = "setKeyPressed", at = @At("HEAD"))
	private static void swoop$keyEvent(int code, boolean pressed, CallbackInfo ci) {
		Tweaks.onKeyEvent(code, pressed);
	}

	@Inject(method = "releaseAllKeys", at = @At("HEAD"))
	private static void swoop$releaseAll(CallbackInfo ci) {
		Tweaks.releaseMouseButtons();
	}
}
