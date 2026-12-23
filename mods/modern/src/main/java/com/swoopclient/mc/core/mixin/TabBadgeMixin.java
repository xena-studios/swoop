package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.social.Badges;
import com.swoopclient.mc.social.Social;
import net.minecraft.client.gui.components.PlayerTabOverlay;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * The Swoop badge in the tab list (docs/core-social.md, hook 4): while the list draws, Swoop
 * players' names get room in front ({@link Badges#mark}), so the game's own column widths
 * include it, and the badge is drawn where the game draws each marked name. The name itself
 * (what servers and other mods read) is untouched.
 */
@Mixin(PlayerTabOverlay.class)
public abstract class TabBadgeMixin {
	//? if >=26.4 {
	@Inject(method = "extractContents", at = @At("HEAD"))
	private void swoop$begin(net.minecraft.client.gui.GuiGraphicsExtractor graphics, int width, net.minecraft.world.scores.Scoreboard board,
			net.minecraft.world.scores.Objective objective, CallbackInfo ci) {
		Badges.tabGraphics = graphics;
	}

	@Inject(method = "extractContents", at = @At("RETURN"))
	private void swoop$end(CallbackInfo ci) {
		Badges.tabGraphics = null;
	}
	//?} else if >=26 {
	/*@Inject(method = "extractRenderState", at = @At("HEAD"))
	private void swoop$begin(net.minecraft.client.gui.GuiGraphicsExtractor graphics, int width, net.minecraft.world.scores.Scoreboard board,
			net.minecraft.world.scores.Objective objective, CallbackInfo ci) {
		Badges.tabGraphics = graphics;
	}

	@Inject(method = "extractRenderState", at = @At("RETURN"))
	private void swoop$end(CallbackInfo ci) {
		Badges.tabGraphics = null;
	}
	*///?} else if >=1.20 {
	/*@Inject(method = "render", at = @At("HEAD"))
	private void swoop$begin(net.minecraft.client.gui.GuiGraphics graphics, int width, net.minecraft.world.scores.Scoreboard board,
			net.minecraft.world.scores.Objective objective, CallbackInfo ci) {
		Badges.tabGraphics = graphics;
	}

	@Inject(method = "render", at = @At("RETURN"))
	private void swoop$end(CallbackInfo ci) {
		Badges.tabGraphics = null;
	}
	*///?} else if >=1.16 {
	/*@Inject(method = "render", at = @At("HEAD"))
	private void swoop$begin(com.mojang.blaze3d.vertex.PoseStack graphics, int width, net.minecraft.world.scores.Scoreboard board,
			net.minecraft.world.scores.Objective objective, CallbackInfo ci) {
		Badges.tabGraphics = graphics;
	}

	@Inject(method = "render", at = @At("RETURN"))
	private void swoop$end(CallbackInfo ci) {
		Badges.tabGraphics = null;
	}
	*///?} else {
	/*@Inject(method = "render", at = @At("HEAD"))
	private void swoop$begin(int width, net.minecraft.world.scores.Scoreboard board, net.minecraft.world.scores.Objective objective, CallbackInfo ci) {
		Badges.tabGraphics = com.swoopclient.mc.platform.Gfx.GL;
	}

	@Inject(method = "render", at = @At("RETURN"))
	private void swoop$end(CallbackInfo ci) {
		Badges.tabGraphics = null;
	}
	*///?}

	@Inject(method = "getNameForDisplay", at = @At("RETURN"), cancellable = true)
	private void swoop$mark(PlayerInfo info, CallbackInfoReturnable<Component> cir) {
		if (Badges.tabGraphics != null && Badges.ready() && Social.badge(info)) {
			cir.setReturnValue(Badges.mark(cir.getReturnValue()));
		}
	}

	//? if >=26.4 {
	@ModifyArg(method = "extractContents", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/GuiGraphicsExtractor;text(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;III)V"), index = 1)
	private Component swoop$badge(net.minecraft.client.gui.Font font, Component text, int x, int y, int color) {
		if (Badges.marked(text)) {
			Badges.drawGui(Badges.tabGraphics, x, y);
		}
		return text;
	}
	//?} else if >=26 {
	/*@ModifyArg(method = "extractRenderState", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/GuiGraphicsExtractor;text(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;III)V"), index = 1)
	private Component swoop$badge(net.minecraft.client.gui.Font font, Component text, int x, int y, int color) {
		if (Badges.marked(text)) {
			Badges.drawGui(Badges.tabGraphics, x, y);
		}
		return text;
	}
	*///?} else if >=1.21.6 {
	/*@ModifyArg(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/GuiGraphics;drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;III)V"), index = 1)
	private Component swoop$badge(net.minecraft.client.gui.Font font, Component text, int x, int y, int color) {
		if (Badges.marked(text)) {
			Badges.drawGui(Badges.tabGraphics, x, y);
		}
		return text;
	}
	*///?} else if >=1.20 {
	/*@ModifyArg(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/GuiGraphics;drawString(Lnet/minecraft/client/gui/Font;Lnet/minecraft/network/chat/Component;III)I"), index = 1)
	private Component swoop$badge(net.minecraft.client.gui.Font font, Component text, int x, int y, int color) {
		if (Badges.marked(text)) {
			Badges.drawGui(Badges.tabGraphics, x, y);
		}
		return text;
	}
	*///?} else if >=1.16 {
	/*@ModifyArg(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/Font;drawShadow(Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/network/chat/Component;FFI)I"), index = 1)
	private Component swoop$badge(com.mojang.blaze3d.vertex.PoseStack pose, Component text, float x, float y, int color) {
		if (Badges.marked(text)) {
			Badges.drawGui(pose, (int) x, (int) y);
		}
		return text;
	}
	*///?} else {
	/*@ModifyArg(method = "render", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/Font;drawShadow(Ljava/lang/String;FFI)I"), index = 0)
	private String swoop$badge(String text, float x, float y, int color) {
		if (Badges.marked(text)) {
			Badges.drawGui(com.swoopclient.mc.platform.Gfx.GL, (int) x, (int) y);
		}
		return text;
	}
	*///?}
}
