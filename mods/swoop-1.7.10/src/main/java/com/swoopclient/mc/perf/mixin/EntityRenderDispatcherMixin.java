package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.EntityCulling;
import net.minecraft.client.render.entity.EntityRenderDispatcher;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * 1.7.10's version of the 1.8.9 mixin (same file in mods/swoop-1.8.9): entities hidden behind
 * walls aren't drawn. 1.7.10 has no separate visibility check, so the world's entity pass skips
 * them where it hands each one to the dispatcher.
 */
@Mixin(EntityRenderDispatcher.class)
public abstract class EntityRenderDispatcherMixin {
	@Inject(method = "renderEntity(Lnet/minecraft/entity/Entity;F)Z", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cull(Entity entity, float tickDelta, CallbackInfoReturnable<Boolean> cir) {
		if (EntityCulling.hidden(entity)) {
			cir.setReturnValue(false);
		}
	}
}
