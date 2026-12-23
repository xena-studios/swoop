package com.swoopclient.bench.mixin;

import com.swoopclient.bench.LegacyBench;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Pins the benchmark camera again right before the frame renders (after ticks and mouse look). */
@Mixin(GameRenderer.class)
public abstract class BenchGameRendererMixin {
	@Inject(method = "render(FJZ)V", at = @At("HEAD"))
	private void swoopBench$render(float tickDelta, long nanos, boolean renderLevel, CallbackInfo ci) {
		if (LegacyBench.enabled()) {
			LegacyBench.holdCamera(Minecraft.getInstance());
		}
	}
}
