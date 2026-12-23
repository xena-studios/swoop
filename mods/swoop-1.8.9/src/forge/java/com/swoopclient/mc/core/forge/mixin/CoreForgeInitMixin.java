package com.swoopclient.mc.core.forge.mixin;

import com.swoopclient.mc.core.SwoopCore;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Starts Swoop Core where Legacy Fabric runs client entry points: the start of game startup. */
@Mixin(value = MinecraftClient.class, priority = 900)
public abstract class CoreForgeInitMixin {
	@Inject(method = "initializeGame", at = @At("HEAD"))
	private void swoop$initCore(CallbackInfo ci) {
		SwoopCore.init();
	}
}
