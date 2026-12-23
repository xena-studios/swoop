package com.swoopclient.mc.serverapi.mixin;

import com.swoopclient.mc.serverapi.Toasts;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Swoop's toasts above any open screen: drawn at the end of the frame, after the screen (the
 * GUI projection is still set up then). Without a screen the HUD draws them
 * ({@link InGameHudToastsMixin}).
 */
// Before the full mod's frame-end hooks (screen transitions, dev captures) at the same point.
@Mixin(value = GameRenderer.class, priority = 900)
public abstract class GameRendererToastsMixin {
	//? if <1.8 {
	/*@Inject(method = "renderGui(F)V", at = @At("RETURN"))
	private void swoop$toastsOverScreens(float tickDelta, CallbackInfo ci) {
	*///?} else if <1.8.2 {
	/*// 1.8 and 1.8.1: GameRenderer#render(float) (1.8.2 added the frame's end time).
	@Inject(method = "method_9775(F)V", at = @At("RETURN"))
	private void swoop$toastsOverScreens(float tickDelta, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "render(FJ)V", at = @At("RETURN"))
	private void swoop$toastsOverScreens(float tickDelta, long nanoTime, CallbackInfo ci) {
	//?}
		MinecraftClient client = MinecraftClient.getInstance();
		if (client.currentScreen != null) {
			Toasts.render(client);
		}
	}
}
