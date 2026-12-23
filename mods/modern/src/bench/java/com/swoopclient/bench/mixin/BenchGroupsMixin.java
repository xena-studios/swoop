package com.swoopclient.bench.mixin;

import com.swoopclient.bench.ModernBench;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** SWOOP_BENCH_AB=nogroups: Swoop's KeptDebugGroups off while the experiment is on. Not there without Swoop. */
@Pseudo
@Mixin(targets = "com.swoopclient.mc.debug.KeptDebugGroups", remap = false)
public abstract class BenchGroupsMixin {
	@Inject(method = "draw", at = @At("HEAD"), cancellable = true, require = 0)
	private static void swoopBench$off(CallbackInfoReturnable<Object> cir) {
		if (ModernBench.trying("nogroups")) {
			cir.setReturnValue(null);
		}
	}

	@Inject(method = "drawn", at = @At("HEAD"), cancellable = true, require = 0)
	private static void swoopBench$notKept(CallbackInfo ci) {
		if (ModernBench.trying("nogroups")) {
			ci.cancel();
		}
	}
}
