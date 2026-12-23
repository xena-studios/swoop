package com.swoopclient.mc.tweaks;

import net.minecraft.client.MinecraftClient;
//? if >=1.8 {
import net.minecraft.client.particle.ParticleType;
//?}
import net.minecraft.entity.Entity;

/** Crit and sharpness particles, multiplied by the Hit Particles settings. */
public final class Particles {
	private Particles() {
	}

	//? if <1.8 {
	/*// 1.7.10 has no particle types: a hit's particles come from DamageParticle ("magicCrit" for sharpness).
	public static void emit(Entity target, String type, double multiplier) {
		MinecraftClient client = MinecraftClient.getInstance();
		if (client.particleManager == null || target == null || client.world == null) {
			return;
		}
		int n = (int) Math.round(multiplier);
		for (int i = 0; i < n; i++) {
			client.particleManager.addParticle(new net.minecraft.client.particle.DamageParticle(client.world, target, type));
		}
	}

	public static void crits(Entity target) {
		emit(target, "crit", Tweaks.particles.isActive() ? Tweaks.critMultiplier.get() : 1);
	}

	public static void sharpness(Entity target) {
		emit(target, "magicCrit", Tweaks.particles.isActive() ? Tweaks.sharpMultiplier.get() : 1);
	}
	*///?} else {
	// Spawn `multiplier` emitters of `type` on `target`.
	public static void emit(Entity target, ParticleType type, double multiplier) {
		MinecraftClient client = MinecraftClient.getInstance();
		if (client.particleManager == null || target == null) {
			return;
		}
		int n = (int) Math.round(multiplier);
		for (int i = 0; i < n; i++) {
			client.particleManager.addEmitter(target, type);
		}
	}

	public static void crits(Entity target) {
		emit(target, ParticleType.CRIT, Tweaks.particles.isActive() ? Tweaks.critMultiplier.get() : 1);
	}

	public static void sharpness(Entity target) {
		emit(target, ParticleType.CRIT_MAGIC, Tweaks.particles.isActive() ? Tweaks.sharpMultiplier.get() : 1);
	}
	//?}
}
