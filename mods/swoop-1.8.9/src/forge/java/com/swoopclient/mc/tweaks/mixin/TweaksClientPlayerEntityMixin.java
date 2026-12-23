// Forge variant: Forge's Mixin (0.7.11, or 0.8.5 on 1.12.2) has no MixinExtras, so the
// MixinExtras injectors of src/main are plain @Redirects here. Keep the two in step.
package com.swoopclient.mc.tweaks.mixin;

import org.spongepowered.asm.mixin.injection.Redirect;
import com.swoopclient.mc.tweaks.Particles;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.entity.Entity;
import net.minecraft.entity.player.ClientPlayerEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Toggle sprint (the sprint key reads as held while toggled) and hit particle multipliers. */
@Mixin(ClientPlayerEntity.class)
public abstract class TweaksClientPlayerEntityMixin {
	@Redirect(method = "tickMovement", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/option/KeyBinding;isPressed()Z"))
	private boolean swoop$toggleSprint(KeyBinding key) {
		boolean pressed = key.isPressed();
		if (Tweaks.toggleSprint != null && key == MinecraftClient.getInstance().options.sprintKey) {
			return pressed || Tweaks.sprintHeld();
		}
		return pressed;
	}

	@Inject(method = "addCritParticles", at = @At("HEAD"), cancellable = true)
	private void swoop$crits(Entity target, CallbackInfo ci) {
		if (Tweaks.particles != null && Tweaks.particles.isActive()) {
			Particles.crits(target);
			ci.cancel();
		}
	}

	@Inject(method = "addEnchantedHitParticles", at = @At("HEAD"), cancellable = true)
	private void swoop$sharpness(Entity target, CallbackInfo ci) {
		if (Tweaks.particles != null && Tweaks.particles.isActive()) {
			Particles.sharpness(target);
			ci.cancel();
		}
	}
}
