package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.EntityCulling;
import net.minecraft.block.entity.BlockEntity;
import net.minecraft.client.render.block.entity.BlockEntityRenderDispatcher;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 1.7.10's version of the 1.8.9 mixin (same file in mods/swoop-1.8.9): chests, signs and other
 * block entities hidden behind walls aren't drawn. 1.7.10 draws the breaking animation over the
 * block itself, not through this method, so nothing else needs to stay.
 */
@Mixin(BlockEntityRenderDispatcher.class)
public abstract class BlockEntityRenderDispatcherMixin {
	@Inject(method = "render(Lnet/minecraft/block/entity/BlockEntity;F)V", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cull(BlockEntity blockEntity, float tickDelta, CallbackInfo ci) {
		if (EntityCulling.hidden(blockEntity)) {
			ci.cancel();
		}
	}
}
