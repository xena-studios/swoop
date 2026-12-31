package com.swoopclient.mc.mixin;

import com.swoopclient.mc.tweaks.Hitboxes;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Hitboxes, 1.21.5 to 1.21.10: living entities add their eye-height box here (elsewhere: TweaksHitboxMixin). */
@Mixin(net.minecraft.client.renderer.entity.LivingEntityRenderer.class)
public abstract class TweaksHitboxEyesMixin {
	//? if >=1.21.5 && <1.21.11 {
	/*@Inject(method = "extractAdditionalHitboxes(Lnet/minecraft/world/entity/LivingEntity;Lcom/google/common/collect/ImmutableList$Builder;F)V",
			at = @At("HEAD"), cancellable = true)
	private void swoop$eyes(net.minecraft.world.entity.LivingEntity entity,
			com.google.common.collect.ImmutableList.Builder<?> boxes, float partialTicks, CallbackInfo ci) {
		if (Hitboxes.hidesEyes()) {
			ci.cancel();
		}
	}
	*///?}
}
