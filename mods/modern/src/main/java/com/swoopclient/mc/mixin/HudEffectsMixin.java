package com.swoopclient.mc.mixin;

import com.swoopclient.mc.hud.Hud;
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

/** Vanilla's effect icons stay hidden while Swoop's "Potion effects" element shows them (Hud.replacesVanillaEffects). */
//? if >=26.2 {
@Mixin(net.minecraft.client.gui.Hud.class)
//?} else if >=26 {
/*@Mixin(net.minecraft.client.gui.Gui.class)
*///?} else {
/*@Mixin(net.minecraft.client.gui.Gui.class)
*///?}
public abstract class HudEffectsMixin {
	//? if >=1.21 {
	//? if >=26.4 {
	@Inject(method = "extractEffects(Lnet/minecraft/client/gui/GuiGraphicsExtractor;)V", at = @At("HEAD"), cancellable = true)
	private void swoop$effects(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else if >=26 {
	/*@Inject(method = "extractEffects", at = @At("HEAD"), cancellable = true)
	private void swoop$effects(GuiGraphicsExtractor g, net.minecraft.client.DeltaTracker delta, CallbackInfo ci) {
	*///?} else {
	/*@Inject(method = "renderEffects", at = @At("HEAD"), cancellable = true)
	private void swoop$effects(GuiGraphics g, net.minecraft.client.DeltaTracker delta, CallbackInfo ci) {
	*///?}
		if (Hud.replacesVanillaEffects()) {
			ci.cancel();
		}
	}
	//?} else if >=1.20.5 {
	/*@Inject(method = "renderEffects(Lnet/minecraft/client/gui/GuiGraphics;F)V", at = @At("HEAD"), cancellable = true)
	private void swoop$effects(GuiGraphics g, float partialTicks, CallbackInfo ci) {
		if (Hud.replacesVanillaEffects()) {
			ci.cancel();
		}
	}
	*///?} else if <1.16 {
	/*@Inject(method = "renderEffects()V", at = @At("HEAD"), cancellable = true)
	private void swoop$effects(CallbackInfo ci) {
		if (Hud.replacesVanillaEffects()) {
			ci.cancel();
		}
	}
	*///?} else if <1.20 {
	/*@Inject(method = "renderEffects(Lcom/mojang/blaze3d/vertex/PoseStack;)V", at = @At("HEAD"), cancellable = true)
	private void swoop$effects(PoseStack g, CallbackInfo ci) {
		if (Hud.replacesVanillaEffects()) {
			ci.cancel();
		}
	}
	*///?} else {
	/*@Inject(method = "renderEffects(Lnet/minecraft/client/gui/GuiGraphics;)V", at = @At("HEAD"), cancellable = true)
	private void swoop$effects(GuiGraphics g, CallbackInfo ci) {
		if (Hud.replacesVanillaEffects()) {
			ci.cancel();
		}
	}
	*///?}
}
