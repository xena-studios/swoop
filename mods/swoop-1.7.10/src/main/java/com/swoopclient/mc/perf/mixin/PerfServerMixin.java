package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.core.BuildFlags;
import com.swoopclient.mc.perf.dev.Town1710;
import net.minecraft.server.MinecraftServer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 1.7.10 only, dev builds only: the benchmark's work on the integrated server's thread (1.7.10's
 * server has no task queue; Town1710). Does nothing in release builds.
 */
@Mixin(MinecraftServer.class)
public abstract class PerfServerMixin {
	@Inject(method = "tick", at = @At("HEAD"))
	private void swoopPerf$benchTasks(CallbackInfo ci) {
		if (BuildFlags.DEV) {
			Town1710.serverTick();
		}
	}
}
