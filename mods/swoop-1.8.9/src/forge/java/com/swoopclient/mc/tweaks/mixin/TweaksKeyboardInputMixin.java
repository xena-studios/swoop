// Forge variant: Forge's Mixin (0.7.11, or 0.8.5 on 1.12.2) has no MixinExtras, so the
// MixinExtras injectors of src/main are plain @Redirects here. Keep the two in step.
package com.swoopclient.mc.tweaks.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.input.KeyboardInput;
import net.minecraft.client.option.KeyBinding;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Toggle sneak: the sneak key reads as held while toggled. */
@Mixin(KeyboardInput.class)
public abstract class TweaksKeyboardInputMixin {
	@Redirect(method = "tick", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/option/KeyBinding;isPressed()Z"))
	private boolean swoop$toggleSneak(KeyBinding key) {
		boolean pressed = key.isPressed();
		if (Tweaks.toggleSprint != null && key == MinecraftClient.getInstance().options.sneakKey) {
			return pressed || Tweaks.sneakHeld();
		}
		return pressed;
	}
}
