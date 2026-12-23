package com.swoopclient.mc.mixin;

import com.swoopclient.mc.menus.VanillaButtons;
import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.gui.components.AbstractSliderButton;
import net.minecraft.client.gui.components.AbstractWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if >=26 {
import net.minecraft.client.gui.GuiGraphicsExtractor;
//?} else if <1.16 {
//?} else if <1.20 {
/*import com.mojang.blaze3d.vertex.PoseStack;
*///?} else {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}

/**
 * From 1.19.4 sliders draw themselves (before, through AbstractWidget's button drawing, which
 * {@link AbstractButtonMixin} handles): in the Swoop and Pixel styles vanilla's are painted by
 * {@link VanillaButtons}. Only listed from 1.19.4 (swoop.gradle.kts).
 */
@Mixin(AbstractSliderButton.class)
public abstract class AbstractSliderButtonMixin {
	//? if >=26.4 {
	@Inject(method = "extractWidgetRenderState", at = @At("HEAD"), cancellable = true)
	private void swoop$face(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else if >=26 {
	/*@Inject(method = "extractWidgetRenderState", at = @At("HEAD"), cancellable = true)
	private void swoop$face(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?} else if <1.16 {
	/*// Not listed before 1.19.4; this only has to compile.
	private void swoop$face(int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		Object g = Gfx.GL;
	*///?} else if <1.20 {
	/*@Inject(method = "renderWidget", at = @At("HEAD"), cancellable = true)
	private void swoop$face(PoseStack g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?} else {
	/*@Inject(method = "renderWidget", at = @At("HEAD"), cancellable = true)
	private void swoop$face(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?}
		Object saved = Gfx.save();
		Gfx.begin(g);
		try {
			if (VanillaButtons.slider((AbstractWidget) (Object) this)) {
				ci.cancel();
			}
		} finally {
			Gfx.restore(saved);
		}
	}
}
