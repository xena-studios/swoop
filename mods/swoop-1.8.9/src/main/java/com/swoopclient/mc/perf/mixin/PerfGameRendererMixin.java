package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.dev.Bench;
import com.swoopclient.mc.core.BuildFlags;
import com.swoopclient.mc.perf.EntityCulling;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Tells the culling thread where the camera is, every frame (and, dev builds, holds the benchmark camera). */
@Mixin(GameRenderer.class)
public abstract class PerfGameRendererMixin {
	@Shadow
	@Final
	private MinecraftClient client;

	@Inject(method = "renderWorld(FJ)V", at = @At("HEAD"))
	private void swoopPerf$camera(float tickDelta, long limitTime, CallbackInfo ci) {
		if (BuildFlags.DEV && Bench.enabled()) {
			Bench.holdCamera(client); // after any mouse look this frame
		}
		EntityCulling.frame(client, tickDelta);
	}
}
