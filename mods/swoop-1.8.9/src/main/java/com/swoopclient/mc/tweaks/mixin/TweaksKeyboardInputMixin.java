package com.swoopclient.mc.tweaks.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.input.KeyboardInput;
import net.minecraft.client.option.KeyBinding;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;

/** Toggle sneak: the sneak key reads as held while toggled. */
@Mixin(KeyboardInput.class)
public abstract class TweaksKeyboardInputMixin {
	@WrapOperation(method = "tick", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/option/KeyBinding;isPressed()Z"))
	private boolean swoop$toggleSneak(KeyBinding key, Operation<Boolean> original) {
		boolean pressed = original.call(key);
		if (Tweaks.toggleSprint != null && key == MinecraftClient.getInstance().options.sneakKey) {
			return pressed || Tweaks.sneakHeld();
		}
		return pressed;
	}
}
