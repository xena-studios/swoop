package com.swoopclient.bench.mixin;

import com.swoopclient.bench.ModernBench;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Pins the benchmark camera again right before the frame renders (after ticks and mouse look). */
@Mixin(GameRenderer.class)
public abstract class BenchGameRendererMixin {
	@Inject(method = "render", at = @At("HEAD"))
	private void swoopBench$render(CallbackInfo ci) {
		if (ModernBench.enabled()) {
			ModernBench.holdCamera(Minecraft.getInstance());
		}
	}
}
