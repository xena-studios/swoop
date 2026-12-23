package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.EntityCulling;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderDispatcher;
import net.minecraft.world.level.block.entity.BlockEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
//? if >=1.21.10 {
import net.minecraft.client.renderer.feature.ModelFeatureRenderer;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//?} else if >=1.15 {
/*import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.renderer.MultiBufferSource;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
*///?} else {
/*import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
*///?}

/**
 * perf.entityculling: chests, signs and other block entities hidden behind walls aren't drawn.
 * From 1.21.10 the game first collects a render state per block entity and skips those it gets
 * none for; before, it draws each straight away.
 */
@Mixin(BlockEntityRenderDispatcher.class)
public abstract class BlockEntityRenderDispatcherMixin {
	//? if >=26.2 {
	@Inject(method = "tryExtractRenderState", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cull(BlockEntity blockEntity, float partialTicks, ModelFeatureRenderer.CrumblingOverlay breaking, boolean outline,
			CallbackInfoReturnable<Object> cir) {
		// Breaking animations always draw.
		if (breaking == null && EntityCulling.hidden(blockEntity)) {
			cir.setReturnValue(null);
		}
	}
	//?} else if >=1.21.10 {
	/*@Inject(method = "tryExtractRenderState", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cull(BlockEntity blockEntity, float partialTicks, ModelFeatureRenderer.CrumblingOverlay breaking,
			CallbackInfoReturnable<Object> cir) {
		// Breaking animations always draw.
		if (breaking == null && EntityCulling.hidden(blockEntity)) {
			cir.setReturnValue(null);
		}
	}
	*///?} else if >=1.15 {
	/*@Inject(method = "render(Lnet/minecraft/world/level/block/entity/BlockEntity;FLcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;)V",
			at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cull(BlockEntity blockEntity, float tickDelta, PoseStack pose, MultiBufferSource buffers, CallbackInfo ci) {
		if (EntityCulling.hidden(blockEntity)) {
			ci.cancel();
		}
	}
	*///?} else {
	/*@Inject(method = "render(Lnet/minecraft/world/level/block/entity/BlockEntity;FI)V", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cull(BlockEntity blockEntity, float tickDelta, int destroyStage, CallbackInfo ci) {
		// Breaking animations (destroyStage >= 0) always draw.
		if (destroyStage < 0 && EntityCulling.hidden(blockEntity)) {
			ci.cancel();
		}
	}
	*///?}
}
