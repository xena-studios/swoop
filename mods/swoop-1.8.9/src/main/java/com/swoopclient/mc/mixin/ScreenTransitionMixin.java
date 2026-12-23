package com.swoopclient.mc.mixin;

import com.swoopclient.mc.gui.ScreenTransition;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Keeps the old menu's last frame when the screen changes, for {@link ScreenTransition}. */
@Mixin(MinecraftClient.class)
public abstract class ScreenTransitionMixin {
	@Shadow
	public Screen currentScreen;

	@Inject(method = "setScreen", at = @At("HEAD"))
	private void swoop$transition(Screen screen, CallbackInfo ci) {
		ScreenTransition.onSetScreen((MinecraftClient) (Object) this, currentScreen, screen);
	}
}
