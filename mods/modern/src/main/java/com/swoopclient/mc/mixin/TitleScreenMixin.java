package com.swoopclient.mc.mixin;

import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.mc.menus.MenuRestyle;
import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//? if >=26 {
import net.minecraft.client.gui.GuiGraphicsExtractor;
//?} else if <1.15 {
//?} else if <1.20 {
/*import com.mojang.blaze3d.vertex.PoseStack;
*///?} else {
/*import net.minecraft.client.gui.GuiGraphics;
*///?}
//? if >=1.21.9 {
import net.minecraft.client.input.MouseButtonEvent;
//?}

/**
 * The title screen, restyled in place in the Swoop theme (see {@link MenuRestyle}): vanilla and
 * other mods build their buttons as usual, Swoop adds its own, then lays them all out and draws
 * Swoop's background, panel and logo. In the Classic theme only Swoop's button is added.
 */
@Mixin(TitleScreen.class)
// Before 1.15 not a subclass of Screen (see ScreenInvoker).
//? if <1.15 {
/*public abstract class TitleScreenMixin {
*///?} else {
public abstract class TitleScreenMixin extends Screen {
	protected TitleScreenMixin(Component title) {
		super(title);
	}
//?}
	@Unique
	private MenuRestyle.State swoop$state;

	@Inject(method = "init", at = @At("TAIL"))
	private void swoop$init(CallbackInfo ci) {
		for (AbstractWidget w : MenuRestyle.buttonsFor((Screen) (Object) this, MenuScreen.TITLE)) {
			//? if >=1.17 {
			addRenderableWidget(w);
			//?} else if >=1.15 {
			/*addButton(w);
			*///?} else {
			/*((ScreenInvoker) (Object) this).swoop$addButton(w);
			*///?}
		}
	}

	//? if >=1.20.5 {
	//? if >=26 {
	@Inject(method = "extractRenderState", at = @At("HEAD"))
	//?} else {
	/*@Inject(method = "render", at = @At("HEAD"))
	*///?}
	//? if >=26.4 {
	private void swoop$begin(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else if >=26 {
	/*private void swoop$begin(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?} else {
	/*private void swoop$begin(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?}
		swoop$state = MenuRestyle.prepare((Screen) (Object) this, MenuScreen.TITLE);
	}

	//? if >=26 {
	@Inject(method = "extractRenderState", at = @At("TAIL"))
	//?} else {
	/*@Inject(method = "render", at = @At("TAIL"))
	*///?}
	//? if >=26.4 {
	private void swoop$end(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else if >=26 {
	/*private void swoop$end(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?} else {
	/*private void swoop$end(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?}
		swoop$finish(g);
	}

	@Inject(method = "mouseClicked", at = @At("HEAD"), cancellable = true)
	//? if >=1.21.9 {
	private void swoop$click(MouseButtonEvent e, boolean doubleClick, CallbackInfoReturnable<Boolean> cir) {
		if (e.button() == 0 && MenuRestyle.click(swoop$state, e.x(), e.y())) {
			cir.setReturnValue(true);
		}
	}
	//?} else {
	/*private void swoop$click(double x, double y, int button, CallbackInfoReturnable<Boolean> cir) {
		if (button == 0 && MenuRestyle.click(swoop$state, x, y)) {
			cir.setReturnValue(true);
		}
	}
	*///?}
	//?} else if <1.20 {
	/*@Shadow
	private String splash;
	@Unique
	private String swoop$splash;

	//? if <1.16 {
	/^@Inject(method = "render", at = @At("HEAD"))
	private void swoop$begin(int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		Object g = Gfx.GL;
	^///?} else {
	@Inject(method = "render", at = @At("HEAD"))
	private void swoop$begin(PoseStack g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	//?}
		swoop$state = MenuRestyle.prepare((Screen) (Object) this, MenuScreen.TITLE);
		if (swoop$state != null) {
			Gfx.begin(g); // the panorama hook draws through it
			// No yellow splash text (before 1.20 the title screen draws it itself).
			swoop$splash = splash;
			splash = null;
		}
	}

	//? if <1.16 {
	/^@Inject(method = "render", at = @At("TAIL"))
	private void swoop$end(int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		Object g = Gfx.GL;
	^///?} else {
	@Inject(method = "render", at = @At("TAIL"))
	private void swoop$end(PoseStack g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	//?}
		if (swoop$splash != null) {
			splash = swoop$splash;
			swoop$splash = null;
		}
		swoop$finish(g);
	}

	@Inject(method = "mouseClicked", at = @At("HEAD"), cancellable = true)
	private void swoop$click(double x, double y, int button, CallbackInfoReturnable<Boolean> cir) {
		if (button == 0 && MenuRestyle.click(swoop$state, x, y)) {
			cir.setReturnValue(true);
		}
	}
	*///?} else {
	/*@Inject(method = "render", at = @At("HEAD"))
	private void swoop$begin(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		swoop$state = MenuRestyle.prepare((Screen) (Object) this, MenuScreen.TITLE);
		if (swoop$state != null) {
			Gfx.begin(g); // the panorama hook draws through it
		}
	}

	@Inject(method = "render", at = @At("TAIL"))
	private void swoop$end(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		swoop$finish(g);
	}

	@Inject(method = "mouseClicked", at = @At("HEAD"), cancellable = true)
	private void swoop$click(double x, double y, int button, CallbackInfoReturnable<Boolean> cir) {
		if (button == 0 && MenuRestyle.click(swoop$state, x, y)) {
			cir.setReturnValue(true);
		}
	}
	*///?}

	//? if <1.19.4 {
	/*// Before 1.19.4 the title screen draws the Minecraft logo itself: Swoop's panel and logo go
	// where it would be drawn (1.16+: blitOutlineBlack, then the edition strip; before 1.16 plain
	// blits for the logo, drawn over at the edition strip).
	//? if <1.14 {
	/^@org.spongepowered.asm.mixin.injection.Redirect(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/screens/TitleScreen;blit(IIIIII)V"))
	private void swoop$logo(TitleScreen self, int x, int y, int u, int v, int w, int h) {
		if (!MenuRestyle.drawing()) {
			self.blit(x, y, u, v, w, h);
		}
	}

	// 1.13 draws the panorama's overlay over the whole screen without blending: not over Swoop's.
	@org.spongepowered.asm.mixin.injection.Redirect(method = "render", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/gui/screens/TitleScreen;blit(IIFFIIIIFF)V"))
	private void swoop$overlay(int x, int y, float u, float v, int uw, int vh, int w, int h, float tw, float th) {
		if (!MenuRestyle.drawing()) {
			net.minecraft.client.gui.GuiComponent.blit(x, y, u, v, uw, vh, w, h, tw, th);
		}
	}

	// 1.13 draws the edition strip with the float-sized blit.
	@org.spongepowered.asm.mixin.injection.Redirect(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/screens/TitleScreen;blit(IIFFIIFF)V"))
	private void swoop$edition(int x, int y, float u, float v, int w, int h, float tw, float th) {
		if (MenuRestyle.drawing()) {
			MenuRestyle.decorations(MenuRestyle.current());
		} else {
			net.minecraft.client.gui.GuiComponent.blit(x, y, u, v, w, h, tw, th);
		}
	}
	^///?} else if <1.16 {
	/^@org.spongepowered.asm.mixin.injection.Redirect(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/screens/TitleScreen;blit(IIIIII)V"))
	private void swoop$logo(TitleScreen self, int x, int y, int u, int v, int w, int h) {
		if (!MenuRestyle.drawing()) {
			self.blit(x, y, u, v, w, h);
		}
	}

	@org.spongepowered.asm.mixin.injection.Redirect(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/screens/TitleScreen;blit(IIFFIIII)V"))
	private void swoop$edition(int x, int y, float u, float v, int w, int h, int tw, int th) {
		if (MenuRestyle.drawing()) {
			MenuRestyle.decorations(MenuRestyle.current());
		} else {
			net.minecraft.client.gui.GuiComponent.blit(x, y, u, v, w, h, tw, th);
		}
	}
	^///?} else {
	@org.spongepowered.asm.mixin.injection.Redirect(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/screens/TitleScreen;blitOutlineBlack(IILjava/util/function/BiConsumer;)V"))
	private void swoop$logo(TitleScreen self, int x, int y, java.util.function.BiConsumer<Integer, Integer> draw) {
		if (MenuRestyle.drawing()) {
			MenuRestyle.decorations(MenuRestyle.current());
		} else {
			self.blitOutlineBlack(x, y, draw);
		}
	}

	@org.spongepowered.asm.mixin.injection.Redirect(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/screens/TitleScreen;blit(Lcom/mojang/blaze3d/vertex/PoseStack;IIFFIIII)V"))
	private void swoop$edition(PoseStack pose, int x, int y, float u, float v, int w, int h, int tw, int th) {
		if (!MenuRestyle.drawing()) {
			blit(pose, x, y, u, v, w, h, tw, th);
		}
	}
	//?}
	*///?}

	@Unique
	private void swoop$finish(Object g) {
		if (swoop$state == null) {
			return;
		}
		Gfx.restore(g);
		MenuRestyle.overlay(swoop$state);
		Gfx.end();
		MenuRestyle.finish(swoop$state);
	}
}
