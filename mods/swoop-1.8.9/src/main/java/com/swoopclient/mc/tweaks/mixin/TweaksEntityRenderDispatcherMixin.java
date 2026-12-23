package com.swoopclient.mc.tweaks.mixin;

import com.llamalad7.mixinextras.injector.ModifyExpressionValue;
import com.swoopclient.mc.tweaks.Hitboxes;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.render.entity.EntityRenderDispatcher;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Hitboxes: draw them when the module is on, in Swoop's colours. */
@Mixin(EntityRenderDispatcher.class)
public abstract class TweaksEntityRenderDispatcherMixin {
	//? if >=1.9 {
	/*@ModifyExpressionValue(method = "method_12446", at = @At(value = "FIELD",
	*///?} else {
	@ModifyExpressionValue(method = "method_6913", at = @At(value = "FIELD",
	//?}
			target = "Lnet/minecraft/client/render/entity/EntityRenderDispatcher;renderHitboxes:Z"))
	private boolean swoop$showHitboxes(boolean vanilla) {
		return Tweaks.hitboxes == null ? vanilla : Hitboxes.enabled(vanilla);
	}

	@Inject(method = "renderHitbox", at = @At("HEAD"), cancellable = true)
	private void swoop$hitbox(Entity entity, double x, double y, double z, float yaw, float tickDelta, CallbackInfo ci) {
		if (Tweaks.hitboxes != null && Tweaks.hitboxes.isActive()) {
			Hitboxes.draw(entity, x, y, z, tickDelta);
			ci.cancel();
		}
	}
}
