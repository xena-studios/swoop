package com.swoopclient.mc.mixin;

import com.swoopclient.mc.menus.MenuRestyle;
import com.swoopclient.mc.menus.VanillaButtons;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Widgets;
import net.minecraft.client.gui.components.AbstractWidget;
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

/**
 * Buttons in Swoop's restyled title and pause menus get Swoop's face (see {@link MenuRestyle}),
 * and in the Swoop and Pixel styles vanilla's other text buttons too ({@link VanillaButtons}).
 * Before 1.19.4 buttons and sliders draw through AbstractWidget.renderButton (other widgets are
 * left alone); from 1.19.4 sliders have their own hook, {@link AbstractSliderButtonMixin}.
 */
//? if >=1.19.4 {
@Mixin(net.minecraft.client.gui.components.AbstractButton.class)
//?} else {
/*@Mixin(AbstractWidget.class)
*///?}
public abstract class AbstractButtonMixin {
	//? if >=26.4 {
	@Inject(method = "extractWidgetRenderState", at = @At("HEAD"), cancellable = true)
	private void swoop$face(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else if >=26 {
	/*@Inject(method = "extractWidgetRenderState", at = @At("HEAD"), cancellable = true)
	private void swoop$face(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?} else if <1.16 {
	/*@Inject(method = "renderButton", at = @At("HEAD"), cancellable = true)
	private void swoop$face(int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		Object g = Gfx.GL;
	*///?} else if <1.19.4 {
	/*@Inject(method = "renderButton", at = @At("HEAD"), cancellable = true)
	private void swoop$face(PoseStack g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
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
			// Before 1.19.4 every widget comes through here: buttons, sliders, and others left alone.
			AbstractWidget w = (AbstractWidget) (Object) this;
			if (Widgets.isButton(w) ? MenuRestyle.drawButton(w) : VanillaButtons.slider(w)) {
				ci.cancel();
			}
		} finally {
			Gfx.restore(saved);
		}
	}
}
