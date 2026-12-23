package com.swoopclient.bench.mixin;

import com.swoopclient.bench.ModernBench;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** SWOOP_BENCH_AB=nomobs: Swoop's MobsOutOfView off while the experiment is on. Not there without Swoop. */
@Pseudo
@Mixin(targets = "com.swoopclient.mc.tweaks.MobsOutOfView", remap = false)
public abstract class BenchMobsMixin {
	@Inject(method = "skip", at = @At("HEAD"), cancellable = true, require = 0)
	private static void swoopBench$off(Entity e, Frustum view, CallbackInfoReturnable<Boolean> cir) {
		if (ModernBench.trying("nomobs")) {
			cir.setReturnValue(false);
		}
	}

	/** SWOOP_BENCH_MOBS: every mob it skips is put to the game as well, which has to say no too. */
	@Inject(method = "skip", at = @At("RETURN"), require = 0)
	private static void swoopBench$check(Entity e, Frustum view, CallbackInfoReturnable<Boolean> cir) {
		if (ModernBench.MOBS) {
			Minecraft c = Minecraft.getInstance();
			boolean shown = cir.getReturnValue() && c.getEntityRenderDispatcher().shouldRender(e, view, view.getCamX(), view.getCamY(), view.getCamZ(),
					c.getDeltaTracker().getGameTimeDeltaPartialTick(true));
			ModernBench.mob(e, cir.getReturnValue(), shown);
		}
	}
}
