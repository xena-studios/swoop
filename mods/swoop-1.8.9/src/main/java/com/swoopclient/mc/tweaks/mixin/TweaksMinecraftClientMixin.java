package com.swoopclient.mc.tweaks.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.entity.player.ClientPlayerEntity;
import org.spongepowered.asm.mixin.Shadow;
import net.minecraft.entity.player.PlayerInventory;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Ticks the tweaks, and lets the scroll wheel adjust zoom while zooming. */
@Mixin(MinecraftClient.class)
public abstract class TweaksMinecraftClientMixin {
	@Shadow
	public GameOptions options;

	/** While blocking, vanilla 1.8 discards attack clicks; with 1.7 blockhitting they still swing the arm. */
	//? if >=1.9 {
	/*@WrapOperation(method = "method_12140", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/option/KeyBinding;wasPressed()Z"))
	*///?} else {
	@WrapOperation(method = "tick", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/option/KeyBinding;wasPressed()Z"))
	//?}
	private boolean swoop$blockhitClick(KeyBinding key, Operation<Boolean> original) {
		boolean pressed = original.call(key);
		ClientPlayerEntity player = ((MinecraftClient) (Object) this).player;
		if (pressed && key == options.attackKey && player != null && com.swoopclient.mc.core.Mc.usingItem(player) && Tweaks.swingWhileUsing()) {
			Tweaks.visualSwing(player);
		}
		return pressed;
	}

	@Inject(method = "tick", at = @At("TAIL"))
	private void swoop$tickTweaks(CallbackInfo ci) {
		if (Tweaks.zoom != null) {
			Tweaks.tick((MinecraftClient) (Object) this);
			Tweaks.devShots((MinecraftClient) (Object) this);
		}
	}

	//? if >=1.9 {
	/*@WrapOperation(method = "tickMouse", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/entity/player/PlayerInventory;scrollInHotbar(I)V"))
	*///?} else {
	@WrapOperation(method = "tick", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/entity/player/PlayerInventory;scrollInHotbar(I)V"))
	//?}
	private void swoop$zoomScroll(PlayerInventory inventory, int wheel, Operation<Void> original) {
		if (Tweaks.zoom == null || !Tweaks.onScroll(wheel)) {
			original.call(inventory, wheel);
		}
	}
}
