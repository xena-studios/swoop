package com.swoopclient.mc.serverapi.mixin;

import com.swoopclient.mc.serverapi.Toasts;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.hud.InGameHud;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Draws Swoop's toasts over the HUD when no screen is open. With a screen open (Swoop's panel,
 * edit mode, the pause menu) they're drawn after it instead ({@link GameRendererToastsMixin}),
 * so a profile switched from inside the panel shows its toast above the panel, not behind it.
 */
@Mixin(InGameHud.class)
public abstract class InGameHudToastsMixin {
	//? if <1.8 {
	/*@Inject(method = "render(FZII)V", at = @At("TAIL"))
	private void swoop$renderToasts(float tickDelta, boolean inScreen, int mouseX, int mouseY, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "render(F)V", at = @At("TAIL"))
	private void swoop$renderToasts(float tickDelta, CallbackInfo ci) {
	//?}
		MinecraftClient client = MinecraftClient.getInstance();
		if (client.currentScreen == null) {
			Toasts.render(client);
		}
	}
}
