package com.swoopclient.mc.mixin;

import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.platform.Gfx;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if >=26 {
import net.minecraft.client.gui.GuiGraphicsExtractor;
//?} else if <1.15 {
//?} else if <1.20 {
/*import com.mojang.blaze3d.vertex.PoseStack;
*///?} else {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}

/** Draws Swoop's HUD on top of the vanilla HUD (Fabric; Forge from 1.20.6). */
//? if >=26.2 {
@Mixin(net.minecraft.client.gui.Hud.class)
//?} else if >=26 {
/*@Mixin(net.minecraft.client.gui.Gui.class)
*///?} else {
/*@Mixin(net.minecraft.client.gui.Gui.class)
*///?}
public abstract class HudMixin {
	// Forge (1.20.6+, the only Forge versions that use this mixin) draws its HUD layers and
	// returns early from this method: draw after any return there, after the last one elsewhere.
	//? if forge {
	/*private static final String END = "RETURN";
	*///?} else {
	private static final String END = "TAIL";
	//?}

	//? if >=26 {
	//? if >=26.4 {
	@Inject(method = "extractRenderState(Lnet/minecraft/client/gui/GuiGraphicsExtractor;)V", at = @At(END))
	private void swoop$hud(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else {
	/*@Inject(method = "extractRenderState", at = @At(END))
	private void swoop$hud(GuiGraphicsExtractor g, net.minecraft.client.DeltaTracker delta, CallbackInfo ci) {
	*///?}
		Gfx.begin(g);
		Hud.render();
		Gfx.end();
	}
	//?} else if >=1.21 {
	/*@Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;Lnet/minecraft/client/DeltaTracker;)V", at = @At(END))
	private void swoop$hud(GuiGraphics g, net.minecraft.client.DeltaTracker delta, CallbackInfo ci) {
		Gfx.begin(g);
		Hud.render();
		Gfx.end();
	}
	*///?} else if <1.16 {
	/*@Inject(method = "render(F)V", at = @At(END))
	private void swoop$hud(float partialTicks, CallbackInfo ci) {
		Gfx.begin(Gfx.GL);
		Hud.render();
		Gfx.end();
	}
	*///?} else if <1.20 {
	/*@Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;F)V", at = @At(END))
	private void swoop$hud(PoseStack g, float partialTicks, CallbackInfo ci) {
		Gfx.begin(g);
		Hud.render();
		Gfx.end();
	}
	*///?} else {
	/*@Inject(method = "render(Lnet/minecraft/client/gui/GuiGraphics;F)V", at = @At(END))
	private void swoop$hud(GuiGraphics g, float partialTicks, CallbackInfo ci) {
		Gfx.begin(g);
		Hud.render();
		Gfx.end();
	}
	*///?}
}
