package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.dev.Bench;
import com.swoopclient.mc.perf.dev.PerfShots;
import com.swoopclient.mc.core.BuildFlags;
//? if >=1.8 {
import com.swoopclient.mc.perf.ChunkTweaks;
//?}
import com.swoopclient.mc.perf.EntityCulling;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Frame and tick hooks: culling and chunk bookkeeping, and (dev builds only) the benchmark and the settings walk. */
@Mixin(MinecraftClient.class)
public abstract class PerfMinecraftClientMixin {
	@Inject(method = "runGameLoop", at = @At("HEAD"))
	private void swoopPerf$frame(CallbackInfo ci) {
		if (BuildFlags.DEV && Bench.enabled()) {
			Bench.frameStart((MinecraftClient) (Object) this);
		}
	}

	@Inject(method = "tick", at = @At("TAIL"))
	private void swoopPerf$tick(CallbackInfo ci) {
		//? if >=1.8 {
		ChunkTweaks.tick();
		//?}
		EntityCulling.tick((MinecraftClient) (Object) this);
		if (BuildFlags.DEV && Bench.enabled()) {
			Bench.tick((MinecraftClient) (Object) this);
		}
		if (BuildFlags.DEV && PerfShots.ENABLED) {
			PerfShots.tick((MinecraftClient) (Object) this);
		}
	}
}
