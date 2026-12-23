package com.swoopclient.mc.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.multiplayer.MultiPlayerGameMode;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Hit Particles' "on every hit": a burst after each of your hits that didn't already show one. */
@Mixin(MultiPlayerGameMode.class)
public abstract class TweaksAttackMixin {
	@Inject(method = "attack", at = @At("HEAD"))
	private void swoop$before(Player player, Entity target, CallbackInfo ci) {
		Tweaks.beforeAttack();
	}

	@Inject(method = "attack", at = @At("TAIL"))
	private void swoop$after(Player player, Entity target, CallbackInfo ci) {
		if (!(target instanceof LivingEntity)) {
			return;
		}
		if (Tweaks.wantsCrit()) {
			player.crit(target);
		}
		if (Tweaks.wantsMagic()) {
			player.magicCrit(target);
		}
	}
}
