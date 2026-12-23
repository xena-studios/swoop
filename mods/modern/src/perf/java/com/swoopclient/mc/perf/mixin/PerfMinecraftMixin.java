package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.ChunkTweaks;
import com.swoopclient.mc.perf.EntityCulling;
import com.swoopclient.mc.core.BuildFlags;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if >=1.17 {
import com.swoopclient.mc.perf.dev.PerfWalk;
import com.swoopclient.mc.perf.dev.ServerBench;
//?} else {
/*import com.swoopclient.mc.perf.dev.PerfShots;
*///?}

/**
 * Frame and tick hooks: culling and chunk bookkeeping, and (dev builds only: BuildFlags.DEV is false
 * in release builds, so these calls compile away) the settings walk and the Forge benchmark.
 */
@Mixin(Minecraft.class)
public abstract class PerfMinecraftMixin {
	@Inject(method = "runTick", at = @At("HEAD"))
	private void swoopPerf$frame(boolean advance, CallbackInfo ci) {
		Minecraft client = (Minecraft) (Object) this;
		EntityCulling.frame(client);
		//? if >=1.17 {
		if (BuildFlags.DEV && ServerBench.ENABLED) {
			ServerBench.frameStart(client);
		}
		//?}
	}

	@Inject(method = "tick", at = @At("TAIL"))
	private void swoopPerf$tick(CallbackInfo ci) {
		Minecraft client = (Minecraft) (Object) this;
		long start = System.nanoTime();
		ChunkTweaks.tick();
		if (client.level == null) {
			ChunkTweaks.clear();
		}
		EntityCulling.tick(client);
		//? if >=1.17 {
		if (BuildFlags.DEV && ServerBench.ENABLED) {
			ServerBench.modTick(System.nanoTime() - start); // this module's own time per tick
			ServerBench.tick(client);
			ServerBench.holdCamera(client); // after the tick moved anything, before the frame draws
		}
		if (BuildFlags.DEV && PerfWalk.ENABLED) {
			PerfWalk.tick(client);
		}
		//?} else {
		/*if (BuildFlags.DEV && PerfShots.ENABLED) {
			PerfShots.tick(client);
		}
		*///?}
	}
}
