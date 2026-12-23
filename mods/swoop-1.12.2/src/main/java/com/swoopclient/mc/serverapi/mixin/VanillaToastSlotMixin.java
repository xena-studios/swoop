package com.swoopclient.mc.serverapi.mixin;

import com.swoopclient.mc.serverapi.VanillaToasts;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * 1.12: notes which of vanilla's toast slots are in use (the toast manager's slot entry draws
 * itself with its slot index), so Swoop's notices can sit below them ({@link VanillaToasts}).
 */
@Mixin(targets = "net.minecraft.class_3264$class_3265")
public abstract class VanillaToastSlotMixin {
	@Inject(method = "method_14496(II)Z", at = @At("HEAD"))
	private void swoop$slot(int width, int slot, CallbackInfoReturnable<Boolean> cir) {
		VanillaToasts.slotDrawn(slot);
	}
}
