package com.swoopclient.mc.tweaks.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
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
	@WrapOperation(method = "tickMovement", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/option/KeyBinding;isPressed()Z"))
	private boolean swoop$toggleSprint(KeyBinding key, Operation<Boolean> original) {
		boolean pressed = original.call(key);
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
