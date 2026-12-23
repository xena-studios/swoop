package com.swoopclient.mc.serverapi.mixin;

import com.swoopclient.mc.serverapi.VanillaToasts;
import net.minecraft.class_3264;
import net.minecraft.client.util.Window;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** 1.12: the end of vanilla's toast pass for a frame ({@link VanillaToasts}). */
@Mixin(class_3264.class)
public abstract class VanillaToastsMixin {
	@Inject(method = "method_14490", at = @At("TAIL"))
	private void swoop$frameDone(Window window, CallbackInfo ci) {
		VanillaToasts.frameDone();
	}
}
