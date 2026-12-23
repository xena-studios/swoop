package com.swoopclient.mc.mixin;

import com.swoopclient.mc.hud.Combat;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ClientPlayerInteractionManager;
import net.minecraft.entity.Entity;
import net.minecraft.entity.player.PlayerEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Your attacks, for the combo and reach displays (read only: nothing about the attack changes). */
@Mixin(ClientPlayerInteractionManager.class)
public abstract class ClientPlayerInteractionManagerMixin {
	@Inject(method = "attackEntity", at = @At("HEAD"))
	private void swoop$attack(PlayerEntity player, Entity target, CallbackInfo ci) {
		Combat.onAttack(MinecraftClient.getInstance(), player, target);
	}
}
