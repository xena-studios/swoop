package com.swoopclient.mc.forge.mixin;

import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.util.Window;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Forge's GuiIngameForge replaces vanilla's HUD render (see ForgeToastsMixin), so the vanilla
 * hooks for Swoop's HUD, the toggle-sprint line and (before 1.9) the crosshair are repeated here
 * (SRG names).
 */
@Pseudo
@Mixin(targets = "net.minecraftforge.client.GuiIngameForge", remap = false)
public abstract class ForgeHudMixin {
	//? if <1.8 {
	/*@Inject(method = "func_73830_a(FZII)V", at = @At("TAIL"), remap = false)
	private void swoop$renderHud(float tickDelta, boolean screen, int mouseX, int mouseY, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "func_175180_a(F)V", at = @At("TAIL"), remap = false)
	private void swoop$renderHud(float tickDelta, CallbackInfo ci) {
	//?}
		MinecraftClient client = MinecraftClient.getInstance();
		Hud.render(client);
		if (Tweaks.toggleSprint == null || client.options.debugEnabled || client.options.hudHidden) {
			return;
		}
		String status = Tweaks.status(client);
		if (status != null) {
			Window window = com.swoopclient.mc.core.Mc.window(client);
			client.textRenderer.drawWithShadow(status, window.getWidth() / 2 + 96, window.getHeight() - 10,
					Tweaks.statusColor());
		}
	}

	//? if <1.9 {
	// Swoop's crosshair in place of Forge's (same condition vanilla uses: not in F3, not spectating).
	@Inject(method = "renderCrosshairs(II)V", at = @At("HEAD"), cancellable = true, remap = false)
	private void swoop$crosshair(int width, int height, CallbackInfo ci) {
		if (Tweaks.crosshair != null && Tweaks.crosshair.isActive() && swoop$showCrosshair()) {
			com.swoopclient.mc.tweaks.Crosshair.draw(MinecraftClient.getInstance());
			ci.cancel();
		}
	}
	//?}
	//? if <1.8 {
	/*private boolean swoop$showCrosshair() {
		return true; // 1.7.10's Forge HUD only calls renderCrosshairs when the crosshair shows
	}
	*///?} else if <1.9 {
	private boolean swoop$showCrosshair() {
		return ((InGameHudAccessor) (Object) this).swoop$showCrosshair();
	}
	//?}
	// From 1.9, Forge's renderCrosshairs(float) calls vanilla's method for the crosshair and the
	// attack indicator, so the vanilla hook (TweaksInGameHudMixin) swaps the cross there.
}
