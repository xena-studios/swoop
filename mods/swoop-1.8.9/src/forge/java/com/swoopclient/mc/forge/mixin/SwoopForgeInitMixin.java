package com.swoopclient.mc.forge.mixin;

import com.swoopclient.mc.SwoopMod;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Starts Swoop after Swoop Core (higher priority runs later at the same point). */
@Mixin(value = MinecraftClient.class, priority = 1100)
public abstract class SwoopForgeInitMixin {
	@Inject(method = "initializeGame", at = @At("HEAD"))
	private void swoop$init(CallbackInfo ci) {
		SwoopMod.init();
	}
}
