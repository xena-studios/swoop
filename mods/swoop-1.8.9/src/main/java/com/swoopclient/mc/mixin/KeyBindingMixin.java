package com.swoopclient.mc.mixin;

import com.swoopclient.mc.hud.Clicks;
import net.minecraft.client.option.KeyBinding;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Counts mouse clicks in play (the game reports them as key codes -100 and -99). */
@Mixin(KeyBinding.class)
public abstract class KeyBindingMixin {
	@Inject(method = "onKeyPressed", at = @At("HEAD"))
	private static void swoop$click(int code, CallbackInfo ci) {
		Clicks.onKey(code);
	}
}
