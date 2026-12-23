package com.swoopclient.mc.mixin;

import com.swoopclient.mc.menus.MenuRestyle;
import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.gui.screens.Screen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//? if <1.15 {
//?} else if <1.20 {
/*import com.mojang.blaze3d.vertex.PoseStack;
*///?} else if <1.20.2 {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}

/**
 * 1.20.1: the restyled pause menu's background (26.x hooks PauseScreen's own background method
 * in {@link PauseScreenMixin}; this mixin has nothing to do there).
 */
@Mixin(Screen.class)
public abstract class ScreenMixin {
	@Unique
	private boolean swoop$own;

	//? if <1.16 {
	/*@Inject(method = "renderBackground()V", at = @At("HEAD"), cancellable = true)
	private void swoop$background(CallbackInfo ci) {
		if (!((Object) this instanceof PauseScreen) || !MenuRestyle.drawing()) {
			return;
		}
		Object saved = Gfx.save();
		Gfx.begin(Gfx.GL);
		swoop$own = MenuRestyle.background(MenuRestyle.current());
		if (swoop$own) {
			MenuRestyle.decorations(MenuRestyle.current());
			ci.cancel();
		}
		Gfx.restore(saved);
	}

	@Inject(method = "renderBackground()V", at = @At("TAIL"))
	private void swoop$backgroundDone(CallbackInfo ci) {
		if ((Object) this instanceof PauseScreen && MenuRestyle.drawing() && !swoop$own) {
			Object saved = Gfx.save();
			Gfx.begin(Gfx.GL);
			MenuRestyle.decorations(MenuRestyle.current());
			Gfx.restore(saved);
		}
	}
	*///?} else if <1.20 {
	/*@Inject(method = "renderBackground(Lcom/mojang/blaze3d/vertex/PoseStack;)V", at = @At("HEAD"), cancellable = true)
	private void swoop$background(PoseStack g, CallbackInfo ci) {
		if (!((Object) this instanceof PauseScreen) || !MenuRestyle.drawing()) {
			return;
		}
		Object saved = Gfx.save();
		Gfx.begin(g);
		swoop$own = MenuRestyle.background(MenuRestyle.current());
		if (swoop$own) {
			MenuRestyle.decorations(MenuRestyle.current());
			ci.cancel();
		}
		Gfx.restore(saved);
	}

	@Inject(method = "renderBackground(Lcom/mojang/blaze3d/vertex/PoseStack;)V", at = @At("TAIL"))
	private void swoop$backgroundDone(PoseStack g, CallbackInfo ci) {
		if ((Object) this instanceof PauseScreen && MenuRestyle.drawing() && !swoop$own) {
			Object saved = Gfx.save();
			Gfx.begin(g);
			MenuRestyle.decorations(MenuRestyle.current());
			Gfx.restore(saved);
		}
	}
	*///?} else if <1.20.2 {
	/*@Inject(method = "renderBackground(Lnet/minecraft/client/gui/GuiGraphics;)V", at = @At("HEAD"), cancellable = true)
	private void swoop$background(GuiGraphics g, CallbackInfo ci) {
		if (!((Object) this instanceof PauseScreen) || !MenuRestyle.drawing()) {
			return;
		}
		Object saved = Gfx.save();
		Gfx.begin(g);
		swoop$own = MenuRestyle.background(MenuRestyle.current());
		if (swoop$own) {
			MenuRestyle.decorations(MenuRestyle.current());
			ci.cancel();
		}
		Gfx.restore(saved);
	}

	@Inject(method = "renderBackground(Lnet/minecraft/client/gui/GuiGraphics;)V", at = @At("TAIL"))
	private void swoop$backgroundDone(GuiGraphics g, CallbackInfo ci) {
		if ((Object) this instanceof PauseScreen && MenuRestyle.drawing() && !swoop$own) {
			Object saved = Gfx.save();
			Gfx.begin(g);
			MenuRestyle.decorations(MenuRestyle.current());
			Gfx.restore(saved);
		}
	}
	*///?}
}
