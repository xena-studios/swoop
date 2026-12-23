package com.swoopclient.mc.tweaks.mixin;

import com.swoopclient.mc.tweaks.Particles;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.network.ClientPlayerInteractionManager;
import net.minecraft.entity.Entity;
import net.minecraft.entity.player.PlayerEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Hit particles on every hit you land (visual only: the server decides crits and damage). */
@Mixin(ClientPlayerInteractionManager.class)
public abstract class TweaksInteractionManagerMixin {
	@Inject(method = "attackEntity", at = @At("TAIL"))
	private void swoop$alwaysParticles(PlayerEntity player, Entity target, CallbackInfo ci) {
		if (Tweaks.particles == null || !Tweaks.particles.isActive()) {
			return;
		}
		if (Tweaks.alwaysCrits.isOn()) {
			Particles.crits(target);
		}
		if (Tweaks.alwaysSharpness.isOn()) {
			Particles.sharpness(target);
		}
	}
}
