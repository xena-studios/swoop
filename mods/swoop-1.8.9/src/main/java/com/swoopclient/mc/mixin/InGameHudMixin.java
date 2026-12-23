package com.swoopclient.mc.mixin;

import com.swoopclient.mc.hud.Hud;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.hud.InGameHud;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Draws Swoop's HUD modules on top of the vanilla HUD. */
@Mixin(InGameHud.class)
public abstract class InGameHudMixin {
	//? if <1.8 {
	/*@Inject(method = "render(FZII)V", at = @At("TAIL"))
	private void swoop$renderHud(float tickDelta, boolean inScreen, int mouseX, int mouseY, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "render(F)V", at = @At("TAIL"))
	private void swoop$renderHud(float tickDelta, CallbackInfo ci) {
	//?}
		Hud.render(MinecraftClient.getInstance());
	}
}
