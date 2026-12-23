package com.swoopclient.mc.tweaks.mixin;

import com.llamalad7.mixinextras.injector.ModifyExpressionValue;
import com.swoopclient.mc.tweaks.Crosshair;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.client.util.Window;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** The custom crosshair (in place of vanilla's) and the toggle sprint/sneak status line. */
@Mixin(InGameHud.class)
public abstract class TweaksInGameHudMixin {
	//? if >=1.9 {
	/*// 1.12 draws the crosshair, then the attack indicator under it, in its own method: only the
	// cross itself is swapped.
	@com.llamalad7.mixinextras.injector.WrapWithCondition(method = "method_12164", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/hud/InGameHud;drawTexture(IIIIII)V", ordinal = 0))
	private boolean swoop$crosshair(InGameHud hud, int x, int y, int u, int v, int w, int h) {
		if (Tweaks.crosshair != null && Tweaks.crosshair.isActive()) {
			Crosshair.draw(MinecraftClient.getInstance());
			return false;
		}
		return true;
	}
	*///?} else if <1.8 {
	/*// 1.7.10 draws the crosshair inline in its HUD method: its third texture, after the hotbar.
	@com.llamalad7.mixinextras.injector.WrapWithCondition(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/hud/InGameHud;drawTexture(IIIIII)V", ordinal = 2))
	private boolean swoop$crosshair(InGameHud hud, int x, int y, int u, int v, int w, int h) {
		if (Tweaks.crosshair != null && Tweaks.crosshair.isActive()) {
			Crosshair.draw(MinecraftClient.getInstance());
			return false;
		}
		return true;
	}
	*///?} else {
	@ModifyExpressionValue(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/hud/InGameHud;showCrosshair()Z"))
	private boolean swoop$crosshair(boolean show) {
		if (show && Tweaks.crosshair != null && Tweaks.crosshair.isActive()) {
			Crosshair.draw(MinecraftClient.getInstance());
			return false; // skip vanilla's
		}
		return show;
	}
	//?}

	//? if <1.8 {
	/*@Inject(method = "render", at = @At("TAIL"))
	private void swoop$status(float tickDelta, boolean inScreen, int mouseX, int mouseY, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "render", at = @At("TAIL"))
	private void swoop$status(float tickDelta, CallbackInfo ci) {
	//?}
		MinecraftClient client = MinecraftClient.getInstance();
		if (Tweaks.toggleSprint == null || client.options.debugEnabled || client.options.hudHidden) {
			return;
		}
		String status = Tweaks.status(client);
		if (status != null) {
			Window window = com.swoopclient.mc.core.Mc.window(client);
			// Right of the hotbar, where nothing else draws.
			client.textRenderer.drawWithShadow(status, window.getWidth() / 2 + 96, window.getHeight() - 10,
					Tweaks.statusColor());
		}
	}
}
