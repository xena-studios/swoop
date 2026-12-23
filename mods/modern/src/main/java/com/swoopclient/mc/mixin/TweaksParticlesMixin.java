package com.swoopclient.mc.mixin;

import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Hit Particles: more, fewer or no crit and sharpness bursts when you hit something. */
@Mixin(LocalPlayer.class)
public abstract class TweaksParticlesMixin {
	@Inject(method = "crit", at = @At("HEAD"), cancellable = true)
	private void swoop$crit(Entity target, CallbackInfo ci) {
		swoop$burst(target, false, ci);
	}

	@Inject(method = "magicCrit", at = @At("HEAD"), cancellable = true)
	private void swoop$magic(Entity target, CallbackInfo ci) {
		swoop$burst(target, true, ci);
	}

	private static void swoop$burst(Entity target, boolean magic, CallbackInfo ci) {
		Tweaks.shown(magic);
		int n = Tweaks.particleCount(magic);
		if (n == 1) {
			return;
		}
		for (int i = 1; i < n; i++) {
			Mc.client().particleEngine.createTrackingEmitter(target, magic ? ParticleTypes.ENCHANTED_HIT : ParticleTypes.CRIT);
		}
		if (n <= 0) {
			ci.cancel();
		}
	}
}
