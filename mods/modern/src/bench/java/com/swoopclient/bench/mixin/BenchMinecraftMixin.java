package com.swoopclient.bench.mixin;

import com.swoopclient.bench.ModernBench;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Frame start (runTick) and client tick for the dev benchmark; no-ops unless SWOOP_BENCH is set. */
@Mixin(Minecraft.class)
public abstract class BenchMinecraftMixin {
	@Inject(method = "runTick", at = @At("HEAD"))
	private void swoopBench$frame(boolean advanceGameTime, CallbackInfo ci) {
		if (ModernBench.enabled()) {
			ModernBench.frameStart((Minecraft) (Object) this);
		}
	}

	@Inject(method = "tick", at = @At("TAIL"))
	private void swoopBench$tick(CallbackInfo ci) {
		if (ModernBench.enabled()) {
			ModernBench.tick((Minecraft) (Object) this);
		}
	}
}
