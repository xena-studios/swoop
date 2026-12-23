package com.swoopclient.bench.mixin;

import com.swoopclient.bench.ModernBench;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** SWOOP_BENCH_AB=nobaked: Swoop's BakedVertices off while the experiment is on. Not there without Swoop. */
@Pseudo
@Mixin(targets = "com.swoopclient.mc.platform.BakedVertices", remap = false)
public abstract class BenchBakedMixin {
	@Inject(method = "copyTo", at = @At("HEAD"), cancellable = true, require = 0)
	private void swoopBench$off(CallbackInfoReturnable<Boolean> cir) {
		if (ModernBench.trying("nobaked")) {
			cir.setReturnValue(false);
		}
	}
}
