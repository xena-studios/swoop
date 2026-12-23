// Forge variant: Forge's Mixin (0.7.11, or 0.8.5 on 1.12.2) has no MixinExtras, so the
// MixinExtras injectors of src/main are plain @Redirects here. Keep the two in step.
package com.swoopclient.mc.tweaks.mixin;

import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.Shadow;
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
	//? if <1.8 {
	/*// 1.7.10's switch is static.
	@Redirect(method = "method_6913", at = @At(value = "FIELD", opcode = 178,
			target = "Lnet/minecraft/client/render/entity/EntityRenderDispatcher;renderHitboxes:Z"))
	private boolean swoop$showHitboxes() {
		boolean vanilla = EntityRenderDispatcher.renderHitboxes;
		return Tweaks.hitboxes == null ? vanilla : Hitboxes.enabled(vanilla);
	}
	*///?} else {
	@Shadow
	private boolean renderHitboxes;

	//?}
	//? if >=1.9 {
	/*@Redirect(method = "method_12446", at = @At(value = "FIELD", opcode = 180,
			target = "Lnet/minecraft/client/render/entity/EntityRenderDispatcher;renderHitboxes:Z"))
	private boolean swoop$showHitboxes(EntityRenderDispatcher self) {
		boolean vanilla = renderHitboxes;
		return Tweaks.hitboxes == null ? vanilla : Hitboxes.enabled(vanilla);
	}
	*///?} else if >=1.8 {
	@Redirect(method = "method_6913", at = @At(value = "FIELD", opcode = 180,
			target = "Lnet/minecraft/client/render/entity/EntityRenderDispatcher;renderHitboxes:Z"))
	private boolean swoop$showHitboxes(EntityRenderDispatcher self) {
		boolean vanilla = renderHitboxes;
		return Tweaks.hitboxes == null ? vanilla : Hitboxes.enabled(vanilla);
	}
	//?}

	@Inject(method = "renderHitbox", at = @At("HEAD"), cancellable = true)
	private void swoop$hitbox(Entity entity, double x, double y, double z, float yaw, float tickDelta, CallbackInfo ci) {
		if (Tweaks.hitboxes != null && Tweaks.hitboxes.isActive()) {
			Hitboxes.draw(entity, x, y, z, tickDelta);
			ci.cancel();
		}
	}
}
