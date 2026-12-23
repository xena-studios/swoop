package com.swoopclient.mc.mixin;

import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.tweaks.Crosshair;
import com.swoopclient.mc.tweaks.Tweaks;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if >=26 {
import net.minecraft.client.gui.GuiGraphicsExtractor;
//?} else if <1.15 {
//?} else if <1.20 {
/*import com.mojang.blaze3d.vertex.PoseStack;
*///?} else {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}

/**
 * Custom crosshair: where vanilla draws its crosshair sprite (it has already decided whether a
 * crosshair shows at all), Swoop draws its own and gives vanilla's a size of zero. The attack
 * indicator under it stays vanilla's.
 */
//? if >=26.2 {
@Mixin(net.minecraft.client.gui.Hud.class)
//?} else if >=26 {
/*@Mixin(net.minecraft.client.gui.Gui.class)
*///?} else {
/*@Mixin(net.minecraft.client.gui.Gui.class)
*///?}
public abstract class TweaksCrosshairMixin {
	@Unique
	private static Object swoop$g;

	//? if >=1.20.2 {
	//? if >=26.4 {
	private static final String BLIT_SPRITE = "Lnet/minecraft/client/gui/GuiGraphicsExtractor;blitSprite(Lnet/minecraft/client/gui/GuiPipeline;Lnet/minecraft/resources/Identifier;IIII)V";
	//?} else if >=26.3 {
	/*private static final String BLIT_SPRITE = "Lnet/minecraft/client/gui/GuiGraphicsExtractor;blitSprite(Lcom/mojang/renderpearl/api/pipeline/RenderPipeline;Lnet/minecraft/resources/Identifier;IIII)V";
	*///?} else if >=26 {
	/*private static final String BLIT_SPRITE = "Lnet/minecraft/client/gui/GuiGraphicsExtractor;blitSprite(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/resources/Identifier;IIII)V";
	*///?} else {
	/*//? if >=1.21.11 {
	private static final String BLIT_SPRITE = "Lnet/minecraft/client/gui/GuiGraphics;blitSprite(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/resources/Identifier;IIII)V";
	//?} else if >=1.21.6 {
	/^private static final String BLIT_SPRITE = "Lnet/minecraft/client/gui/GuiGraphics;blitSprite(Lcom/mojang/blaze3d/pipeline/RenderPipeline;Lnet/minecraft/resources/ResourceLocation;IIII)V";
	^///?} else if >=1.21.2 {
	/^private static final String BLIT_SPRITE = "Lnet/minecraft/client/gui/GuiGraphics;blitSprite(Ljava/util/function/Function;Lnet/minecraft/resources/ResourceLocation;IIII)V";
	^///?} else {
	/^private static final String BLIT_SPRITE = "Lnet/minecraft/client/gui/GuiGraphics;blitSprite(Lnet/minecraft/resources/ResourceLocation;IIII)V";
	^///?}
	*///?}
	// The sprite's width and height arguments (before 1.21.2 there's no render type argument).
	//? if >=1.21.2 {
	private static final int W = 4;
	//?} else {
	/*private static final int W = 3;
	*///?}

	//? if >=26 {
	@Inject(method = "extractCrosshair", at = @At("HEAD"))
	//?} else {
	/*@Inject(method = "renderCrosshair", at = @At("HEAD"))
	*///?}
	//? if >=26.4 {
	private void swoop$begin(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else if >=26 {
	/*private void swoop$begin(GuiGraphicsExtractor g, net.minecraft.client.DeltaTracker delta, CallbackInfo ci) {
	*///?} else if >=1.21 {
	/*private void swoop$begin(GuiGraphics g, net.minecraft.client.DeltaTracker delta, CallbackInfo ci) {
	*///?} else if >=1.20.5 {
	/*private void swoop$begin(GuiGraphics g, float partialTicks, CallbackInfo ci) {
	*///?} else {
	/*private void swoop$begin(GuiGraphics g, CallbackInfo ci) {
	*///?}
		swoop$g = g;
	}

	//? if >=26 {
	@ModifyArg(method = "extractCrosshair", at = @At(value = "INVOKE", ordinal = 0,
	//?} else {
	/*@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
	*///?}
			target = BLIT_SPRITE), index = W)
	private int swoop$width(int w) {
		return swoop$draw() ? 0 : w;
	}

	//? if >=26 {
	@ModifyArg(method = "extractCrosshair", at = @At(value = "INVOKE", ordinal = 0,
	//?} else {
	/*@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
	*///?}
			target = BLIT_SPRITE), index = W + 1)
	private int swoop$height(int h) {
		return Tweaks.crosshair.isActive() ? 0 : h;
	}
	//?} else if <1.14 {
	/*// 1.13 draws the cross with the float-positioned blit.
	@Inject(method = "renderCrosshair", at = @At("HEAD"))
	private void swoop$begin(CallbackInfo ci) {
		swoop$g = com.swoopclient.mc.platform.Gfx.GL;
	}

	@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/gui/Gui;blit(FFIIII)V"), index = 4)
	private int swoop$width(int w) {
		return swoop$draw() ? 0 : w;
	}

	@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/gui/Gui;blit(FFIIII)V"), index = 5)
	private int swoop$height(int h) {
		return Tweaks.crosshair.isActive() ? 0 : h;
	}
	*///?} else if <1.16 {
	/*@Inject(method = "renderCrosshair", at = @At("HEAD"))
	private void swoop$begin(CallbackInfo ci) {
		swoop$g = com.swoopclient.mc.platform.Gfx.GL;
	}

	@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/gui/Gui;blit(IIIIII)V"), index = 4)
	private int swoop$width(int w) {
		return swoop$draw() ? 0 : w;
	}

	@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/gui/Gui;blit(IIIIII)V"), index = 5)
	private int swoop$height(int h) {
		return Tweaks.crosshair.isActive() ? 0 : h;
	}
	*///?} else if <1.20 {
	/*@Inject(method = "renderCrosshair", at = @At("HEAD"))
	private void swoop$begin(PoseStack g, CallbackInfo ci) {
		swoop$g = g;
	}

	@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/gui/Gui;blit(Lcom/mojang/blaze3d/vertex/PoseStack;IIIIII)V"), index = 5)
	private int swoop$width(int w) {
		return swoop$draw() ? 0 : w;
	}

	@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/gui/Gui;blit(Lcom/mojang/blaze3d/vertex/PoseStack;IIIIII)V"), index = 6)
	private int swoop$height(int h) {
		return Tweaks.crosshair.isActive() ? 0 : h;
	}
	*///?} else {
	/*@Inject(method = "renderCrosshair", at = @At("HEAD"))
	private void swoop$begin(GuiGraphics g, CallbackInfo ci) {
		swoop$g = g;
	}

	@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/gui/GuiGraphics;blit(Lnet/minecraft/resources/ResourceLocation;IIIIII)V"), index = 5)
	private int swoop$width(int w) {
		return swoop$draw() ? 0 : w;
	}

	@ModifyArg(method = "renderCrosshair", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/gui/GuiGraphics;blit(Lnet/minecraft/resources/ResourceLocation;IIIIII)V"), index = 6)
	private int swoop$height(int h) {
		return Tweaks.crosshair.isActive() ? 0 : h;
	}
	*///?}

	/** Draw Swoop's crosshair now, if it's on. */
	@Unique
	private static boolean swoop$draw() {
		if (!Tweaks.crosshair.isActive() || swoop$g == null) {
			return false;
		}
		Object saved = Gfx.save();
		Gfx.restore(swoop$g);
		try {
			Crosshair.draw();
		} finally {
			Gfx.restore(saved);
		}
		return true;
	}
}
