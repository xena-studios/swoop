package com.swoopclient.mc.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.KeyMapping;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * Toggle Sprint on 1.14, which has no vanilla Sprint/Sneak toggles: while Swoop holds Sprint or
 * Sneak ({@link Tweaks#holds}), the key reads as down. Listed only before 1.15 (mixinBefore in
 * swoop.gradle.kts); from 1.15 Swoop drives vanilla's own toggles instead.
 */
@Mixin(KeyMapping.class)
public abstract class KeyHoldMixin {
	@Inject(method = "isDown", at = @At("HEAD"), cancellable = true)
	private void swoop$held(CallbackInfoReturnable<Boolean> cir) {
		if (Tweaks.holds((KeyMapping) (Object) this)) {
			cir.setReturnValue(true);
		}
	}
}
