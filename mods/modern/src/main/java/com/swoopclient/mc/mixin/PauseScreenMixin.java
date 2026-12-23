package com.swoopclient.mc.mixin;

import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.mc.menus.MenuRestyle;
import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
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
 * The pause menu, restyled in place in the Swoop theme like the title screen (see
 * {@link MenuRestyle}). Vanilla's buttons keep doing vanilla's actions (disconnecting, LAN, ...).
 */
@Mixin(PauseScreen.class)
// Before 1.15 not a subclass of Screen (see ScreenInvoker).
//? if <1.15 {
/*public abstract class PauseScreenMixin {
*///?} else {
public abstract class PauseScreenMixin extends Screen {
	protected PauseScreenMixin(Component title) {
		super(title);
	}
//?}
	//? if >=1.15 {
	@Shadow
	@Final
	private boolean showPauseMenu;
	//?} else {
	/*// The 1.14.4 jar also runs on 1.14, and 1.13, whose pause screens have no such flag (they always
	// show the menu): read it by reflection where it exists.
	@Unique
	private static java.lang.reflect.Field swoop$flag;
	@Unique
	private static boolean swoop$flagLooked;

	@Unique
	private boolean swoop$showPauseMenu() {
		if (!swoop$flagLooked) {
			swoop$flagLooked = true;
			for (java.lang.reflect.Field f : PauseScreen.class.getDeclaredFields()) {
				// Swoop's own fields are on the class too (merged in by this mixin): skip them.
				if (f.getType() == boolean.class && !java.lang.reflect.Modifier.isStatic(f.getModifiers()) && !f.getName().startsWith("swoop$")) {
					f.setAccessible(true);
					swoop$flag = f;
					break;
				}
			}
		}
		try {
			return swoop$flag == null || swoop$flag.getBoolean(this);
		} catch (IllegalAccessException e) {
			return true;
		}
	}
	*///?}
	@Unique
	private MenuRestyle.State swoop$state;
	@Unique
	private boolean swoop$opened;
	@Unique
	private boolean swoop$ownBackground;

	@Inject(method = "init", at = @At("TAIL"))
	private void swoop$init(CallbackInfo ci) {
		//? if >=1.15 {
		boolean showPauseMenu = this.showPauseMenu;
		//?} else {
		/*boolean showPauseMenu = swoop$showPauseMenu();
		*///?}
		if (!showPauseMenu) {
			return;
		}
		if (!swoop$opened) {
			swoop$opened = true;
			MenuRestyle.pauseOpened(); // the window still shows the world
		}
		for (AbstractWidget w : MenuRestyle.buttonsFor((Screen) (Object) this, MenuScreen.PAUSE)) {
			//? if >=1.17 {
			addRenderableWidget(w);
			//?} else if >=1.15 {
			/*addButton(w);
			*///?} else {
			/*((ScreenInvoker) (Object) this).swoop$addButton(w);
			*///?}
		}
	}

	@Unique
	private void swoop$prepare() {
		//? if >=1.15 {
		boolean showPauseMenu = this.showPauseMenu;
		//?} else {
		/*boolean showPauseMenu = swoop$showPauseMenu();
		*///?}
		swoop$state = showPauseMenu ? MenuRestyle.prepare((Screen) (Object) this, MenuScreen.PAUSE) : null;
	}

	//? if >=1.20.2 {
	//? if >=26 {
	@Inject(method = "extractBackground", at = @At("HEAD"), cancellable = true)
	//?} else {
	/*@Inject(method = "renderBackground", at = @At("HEAD"), cancellable = true)
	*///?}
	//? if >=26.4 {
	private void swoop$background(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else if >=26 {
	/*private void swoop$background(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?} else {
	/*private void swoop$background(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?}
		swoop$prepare();
		if (swoop$state == null) {
			return;
		}
		Gfx.begin(g);
		swoop$ownBackground = MenuRestyle.background(swoop$state);
		if (swoop$ownBackground) {
			MenuRestyle.decorations(swoop$state);
			ci.cancel();
		}
		Gfx.end();
	}

	//? if >=26 {
	@Inject(method = "extractBackground", at = @At("TAIL"))
	//?} else {
	/*@Inject(method = "renderBackground", at = @At("TAIL"))
	*///?}
	//? if >=26.4 {
	private void swoop$backgroundDone(GuiGraphicsExtractor g, CallbackInfo ci) {
	//?} else if >=26 {
	/*private void swoop$backgroundDone(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?} else {
	/*private void swoop$backgroundDone(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
	*///?}
		if (swoop$state != null && !swoop$ownBackground) {
			Gfx.begin(g);
			MenuRestyle.decorations(swoop$state);
			Gfx.end();
		}
	}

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
		if (swoop$state == null) {
			swoop$prepare();
		}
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
	//?} else if <1.16 {
	/*@Inject(method = "render", at = @At("HEAD"))
	private void swoop$begin(int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		swoop$prepare();
	}

	@Inject(method = "render", at = @At("TAIL"))
	private void swoop$end(int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		swoop$finish(Gfx.GL);
	}
	*///?} else if <1.20 {
	/*@Inject(method = "render", at = @At("HEAD"))
	private void swoop$begin(PoseStack g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		swoop$prepare();
	}

	@Inject(method = "render", at = @At("TAIL"))
	private void swoop$end(PoseStack g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		swoop$finish(g);
	}
	*///?} else {
	/*@Inject(method = "render", at = @At("HEAD"))
	private void swoop$begin(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		swoop$prepare();
	}

	@Inject(method = "render", at = @At("TAIL"))
	private void swoop$end(GuiGraphics g, int mouseX, int mouseY, float partialTicks, CallbackInfo ci) {
		swoop$finish(g);
	}
	*///?}

	//? if <1.16 {
	/*@org.spongepowered.asm.mixin.injection.Redirect(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/screens/PauseScreen;drawCenteredString(Lnet/minecraft/client/gui/Font;Ljava/lang/String;III)V"))
	private void swoop$title(PauseScreen self, net.minecraft.client.gui.Font font, String text, int x, int y, int color) {
		if (!MenuRestyle.hidesTitle()) {
			self.drawCenteredString(font, text, x, y, color);
		}
	}
	*///?} else if <1.17 {
	/*// The 1.16.5 jar also runs on 1.16 and 1.16.1, which draw the title as FormattedText (given in
	// intermediary names: the 1.16.5 mappings don't have that method). One of the two applies.
	@org.spongepowered.asm.mixin.injection.Redirect(method = "render", require = 0, at = @At(value = "INVOKE",
			target = "Lnet/minecraft/class_433;method_27534(Lnet/minecraft/class_4587;Lnet/minecraft/class_327;Lnet/minecraft/class_5348;III)V"))
	private void swoop$oldTitle(PauseScreen self, PoseStack pose, net.minecraft.client.gui.Font font, net.minecraft.network.chat.FormattedText text,
			int x, int y, int color) {
		if (!MenuRestyle.hidesTitle()) {
			String s = text.getString();
			font.drawShadow(pose, s, x - font.width(s) / 2.0F, y, color);
		}
	}

	@org.spongepowered.asm.mixin.injection.Redirect(method = "render", require = 0, at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/screens/PauseScreen;drawCenteredString(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;III)V"))
	private void swoop$title(PoseStack pose, net.minecraft.client.gui.Font font, Component text, int x, int y, int color) {
		if (!MenuRestyle.hidesTitle()) {
			drawCenteredString(pose, font, text, x, y, color);
		}
	}
	*///?} else if <1.19.3 {
	/*@org.spongepowered.asm.mixin.injection.Redirect(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/screens/PauseScreen;drawCenteredString(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;III)V"))
	private void swoop$title(PoseStack pose, net.minecraft.client.gui.Font font, Component text, int x, int y, int color) {
		if (!MenuRestyle.hidesTitle()) {
			drawCenteredString(pose, font, text, x, y, color);
		}
	}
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
		swoop$state = null;
	}
}
