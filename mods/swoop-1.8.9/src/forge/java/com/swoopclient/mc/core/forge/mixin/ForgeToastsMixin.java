package com.swoopclient.mc.core.forge.mixin;

import com.swoopclient.mc.serverapi.Toasts;
import net.minecraft.client.MinecraftClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Pseudo;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * On Forge the in-game HUD is GuiIngameForge, which overrides vanilla's render without calling it,
 * so the vanilla hook (InGameHudToastsMixin) never runs. Same hook on Forge's class (SRG name).
 */
@Pseudo
@Mixin(targets = "net.minecraftforge.client.GuiIngameForge", remap = false)
public abstract class ForgeToastsMixin {
	//? if <1.8 {
	/*@Inject(method = "func_73830_a(FZII)V", at = @At("TAIL"), remap = false)
	private void swoop$renderToasts(float tickDelta, boolean screen, int mouseX, int mouseY, CallbackInfo ci) {
	*///?} else {
	@Inject(method = "func_175180_a(F)V", at = @At("TAIL"), remap = false)
	private void swoop$renderToasts(float tickDelta, CallbackInfo ci) {
	//?}
		Toasts.render(MinecraftClient.getInstance());
	}
}
