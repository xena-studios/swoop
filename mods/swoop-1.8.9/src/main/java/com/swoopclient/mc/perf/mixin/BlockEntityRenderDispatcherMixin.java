package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.EntityCulling;
import net.minecraft.block.entity.BlockEntity;
import net.minecraft.client.render.block.entity.BlockEntityRenderDispatcher;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** perf.entityculling: chests, signs and other block entities hidden behind walls aren't drawn. */
@Mixin(BlockEntityRenderDispatcher.class)
public abstract class BlockEntityRenderDispatcherMixin {
	@Inject(method = "renderEntity(Lnet/minecraft/block/entity/BlockEntity;FI)V", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cull(BlockEntity blockEntity, float tickDelta, int destroyProgress, CallbackInfo ci) {
		// Breaking animations (destroyProgress >= 0) always draw.
		if (destroyProgress < 0 && EntityCulling.hidden(blockEntity)) {
			ci.cancel();
		}
	}
}
