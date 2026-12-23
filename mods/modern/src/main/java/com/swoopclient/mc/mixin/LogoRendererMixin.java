package com.swoopclient.mc.mixin;

import com.swoopclient.mc.menus.MenuRestyle;
import com.swoopclient.mc.platform.Gfx;
//? if >=1.19.4 {
import net.minecraft.client.gui.components.LogoRenderer;
//?}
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

/** In Swoop's restyled title screen the Minecraft logo makes way for Swoop's panel and logo. */
//? if >=1.19.4 {
@Mixin(LogoRenderer.class)
//?} else {
/*@Mixin(targets = "net.minecraft.client.gui.components.LogoRenderer") // not in the mixin list before 1.19.4 (TitleScreenMixin hides the logo)
*///?}
public abstract class LogoRendererMixin {
	//? if >=1.20.5 {
	//? if >=26 {
	@Inject(method = "extractRenderState(Lnet/minecraft/client/gui/GuiGraphicsExtractor;IFI)V", at = @At("HEAD"), cancellable = true)
	private void swoop$logo(GuiGraphicsExtractor g, int width, float alpha, int offset, CallbackInfo ci) {
	//?} else {
	/*@Inject(method = "renderLogo(Lnet/minecraft/client/gui/GuiGraphics;IFI)V", at = @At("HEAD"), cancellable = true)
	private void swoop$logo(GuiGraphics g, int width, float alpha, int offset, CallbackInfo ci) {
	*///?}
		if (MenuRestyle.drawing()) {
			ci.cancel(); // drawn with the background (PanoramaMixin)
		}
	}
	//?} else if <1.19.4 {
	/**///?} else if <1.20 {
	/*@Inject(method = "renderLogo(Lcom/mojang/blaze3d/vertex/PoseStack;IFI)V", at = @At("HEAD"), cancellable = true)
	private void swoop$logo(PoseStack g, int width, float alpha, int offset, CallbackInfo ci) {
		if (MenuRestyle.drawing()) {
			Object saved = Gfx.save();
			Gfx.begin(g);
			MenuRestyle.decorations(MenuRestyle.current());
			Gfx.restore(saved);
			ci.cancel();
		}
	}
	*///?} else {
	/*@Inject(method = "renderLogo(Lnet/minecraft/client/gui/GuiGraphics;IFI)V", at = @At("HEAD"), cancellable = true)
	private void swoop$logo(GuiGraphics g, int width, float alpha, int offset, CallbackInfo ci) {
		if (MenuRestyle.drawing()) {
			Object saved = Gfx.save();
			Gfx.begin(g);
			MenuRestyle.decorations(MenuRestyle.current());
			Gfx.restore(saved);
			ci.cancel();
		}
	}
	*///?}
}
