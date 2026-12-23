package com.swoopclient.mc.mixin;

import com.swoopclient.mc.menus.MenuRestyle;
import com.swoopclient.mc.platform.Gfx;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if >=26 {
import net.minecraft.client.gui.GuiGraphicsExtractor;
//?} else if >=1.20.5 {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}

/** Swoop's background instead of the panorama behind the restyled title screen. */
//? if >=26 {
@Mixin(net.minecraft.client.renderer.Panorama.class)
//?} else {
/*@Mixin(net.minecraft.client.renderer.PanoramaRenderer.class)
*///?}
public abstract class PanoramaMixin {
	//? if >=1.20.5 {
	//? if >=26 {
	@Inject(method = "extractRenderState", at = @At("HEAD"), cancellable = true)
	//?} else {
	/*@Inject(method = "render", at = @At("HEAD"), cancellable = true)
	*///?}
	//? if >=26.2 {
	private void swoop$background(GuiGraphicsExtractor g, int width, int height, CallbackInfo ci) {
	//?} else if >=26 {
	/*private void swoop$background(GuiGraphicsExtractor g, int width, int height, boolean spin, CallbackInfo ci) {
	*///?} else if >=1.21.6 {
	/*private void swoop$background(GuiGraphics g, int width, int height, boolean spin, CallbackInfo ci) {
	*///?} else {
	/*private void swoop$background(GuiGraphics g, int width, int height, float alpha, float partialTicks, CallbackInfo ci) {
	*///?}
		Object saved = Gfx.save();
		Gfx.begin(g);
		try {
			if (MenuRestyle.background(MenuRestyle.current())) {
				MenuRestyle.decorations(MenuRestyle.current());
				ci.cancel();
			}
		} finally {
			Gfx.restore(saved);
		}
	}
	//?} else {
	/*@Inject(method = "render", at = @At("HEAD"), cancellable = true)
	//? if >=1.14 {
	private void swoop$background(float partialTicks, float alpha, CallbackInfo ci) {
	//?} else {
	/^private void swoop$background(float partialTicks, CallbackInfo ci) {
	^///?}
		// The title screen's render hook made Gfx active for this frame.
		if (Gfx.active() && MenuRestyle.background(MenuRestyle.current())) {
			ci.cancel();
		}
	}
	*///?}
}
