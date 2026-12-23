package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.social.Badges;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
//? if >=1.21.9 {
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//?} else {
/*import org.spongepowered.asm.mixin.injection.ModifyArg;
*///?}

/**
 * The Swoop badge on name tags, part two (docs/core-social.md, hook 4): where the game draws a
 * name tag that {@code NameTagMarkMixin} marked, the badge goes into the space in front of the
 * name, with the name tag's own transform. 1.21.9 and later: next to the name tag's submission
 * (custom geometry, the game's name tag transform repeated). 1.15 to 1.21.8: into the name tag's
 * buffers, on the pass that isn't drawn through walls. 1.13 and 1.14: with GL, on both passes.
 */
//? if >=1.21.9 {
@Mixin(net.minecraft.client.renderer.SubmitNodeCollection.class)
//?} else if >=1.15 {
/*@Mixin(net.minecraft.client.renderer.entity.EntityRenderer.class)
*///?} else {
/*@Mixin(net.minecraft.client.renderer.GameRenderer.class)
*///?}
public abstract class NameTagDrawMixin {
	//? if >=26.2 {
	@Inject(method = "submitNameTag", at = @At("HEAD"))
	private void swoop$badge(com.mojang.blaze3d.vertex.PoseStack pose, net.minecraft.world.phys.Vec3 at, int y, net.minecraft.network.chat.Component text,
			boolean seeThrough, int light, net.minecraft.client.renderer.state.level.CameraRenderState camera, CallbackInfo ci) {
		if (Badges.marked(text) && at != null) {
			Badges.submit((net.minecraft.client.renderer.OrderedSubmitNodeCollector) (Object) this, pose, at, y, text, light, camera.orientation);
		}
	}
	//?} else if >=26 {
	/*@Inject(method = "submitNameTag", at = @At("HEAD"))
	private void swoop$badge(com.mojang.blaze3d.vertex.PoseStack pose, net.minecraft.world.phys.Vec3 at, int y, net.minecraft.network.chat.Component text,
			boolean seeThrough, int light, double distance, net.minecraft.client.renderer.state.level.CameraRenderState camera, CallbackInfo ci) {
		if (Badges.marked(text) && at != null) {
			Badges.submit((net.minecraft.client.renderer.OrderedSubmitNodeCollector) (Object) this, pose, at, y, text, light, camera.orientation);
		}
	}
	*///?} else if >=1.21.9 {
	/*@Inject(method = "submitNameTag", at = @At("HEAD"))
	private void swoop$badge(com.mojang.blaze3d.vertex.PoseStack pose, net.minecraft.world.phys.Vec3 at, int y, net.minecraft.network.chat.Component text,
			boolean seeThrough, int light, double distance, net.minecraft.client.renderer.state.CameraRenderState camera, CallbackInfo ci) {
		if (Badges.marked(text) && at != null) {
			Badges.submit((net.minecraft.client.renderer.OrderedSubmitNodeCollector) (Object) this, pose, at, y, text, light, camera.orientation);
		}
	}
	*///?} else if >=1.21.6 {
	/*@ModifyArg(method = "renderNameTag", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;drawInBatch(Lnet/minecraft/network/chat/Component;FFIZLorg/joml/Matrix4f;Lnet/minecraft/client/renderer/MultiBufferSource;Lnet/minecraft/client/gui/Font$DisplayMode;II)V"), index = 0)
	private net.minecraft.network.chat.Component swoop$badge(net.minecraft.network.chat.Component text, float x, float y, int color, boolean shadow,
			org.joml.Matrix4f matrix, net.minecraft.client.renderer.MultiBufferSource buffers, net.minecraft.client.gui.Font.DisplayMode mode, int background, int light) {
		if (mode != net.minecraft.client.gui.Font.DisplayMode.SEE_THROUGH && Badges.marked(text)) {
			Badges.draw(matrix, buffers, x, y, color, light);
		}
		return text;
	}
	*///?} else if >=1.19.4 {
	/*@ModifyArg(method = "renderNameTag", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;drawInBatch(Lnet/minecraft/network/chat/Component;FFIZLorg/joml/Matrix4f;Lnet/minecraft/client/renderer/MultiBufferSource;Lnet/minecraft/client/gui/Font$DisplayMode;II)I"), index = 0)
	private net.minecraft.network.chat.Component swoop$badge(net.minecraft.network.chat.Component text, float x, float y, int color, boolean shadow,
			org.joml.Matrix4f matrix, net.minecraft.client.renderer.MultiBufferSource buffers, net.minecraft.client.gui.Font.DisplayMode mode, int background, int light) {
		if (mode != net.minecraft.client.gui.Font.DisplayMode.SEE_THROUGH && Badges.marked(text)) {
			Badges.draw(matrix, buffers, x, y, color, light);
		}
		return text;
	}
	*///?} else if >=1.19.3 {
	/*@ModifyArg(method = "renderNameTag", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;drawInBatch(Lnet/minecraft/network/chat/Component;FFIZLorg/joml/Matrix4f;Lnet/minecraft/client/renderer/MultiBufferSource;ZII)I"), index = 0)
	private net.minecraft.network.chat.Component swoop$badge(net.minecraft.network.chat.Component text, float x, float y, int color, boolean shadow,
			org.joml.Matrix4f matrix, net.minecraft.client.renderer.MultiBufferSource buffers, boolean seeThrough, int background, int light) {
		if (!seeThrough && Badges.marked(text)) {
			Badges.draw(matrix, buffers, x, y, color, light);
		}
		return text;
	}
	*///?} else if >=1.16 {
	/*@ModifyArg(method = "renderNameTag", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;drawInBatch(Lnet/minecraft/network/chat/Component;FFIZLcom/mojang/math/Matrix4f;Lnet/minecraft/client/renderer/MultiBufferSource;ZII)I"), index = 0)
	private net.minecraft.network.chat.Component swoop$badge(net.minecraft.network.chat.Component text, float x, float y, int color, boolean shadow,
			com.mojang.math.Matrix4f matrix, net.minecraft.client.renderer.MultiBufferSource buffers, boolean seeThrough, int background, int light) {
		if (!seeThrough && Badges.marked(text)) {
			Badges.draw(matrix, buffers, x, y, color, light);
		}
		return text;
	}
	*///?} else if >=1.15 {
	/*@ModifyArg(method = "renderNameTag", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;drawInBatch(Ljava/lang/String;FFIZLcom/mojang/math/Matrix4f;Lnet/minecraft/client/renderer/MultiBufferSource;ZII)I"), index = 0)
	private String swoop$badge(String text, float x, float y, int color, boolean shadow,
			com.mojang.math.Matrix4f matrix, net.minecraft.client.renderer.MultiBufferSource buffers, boolean seeThrough, int background, int light) {
		if (!seeThrough && Badges.marked(text)) {
			Badges.draw(matrix, buffers, x, y, color, light);
		}
		return text;
	}
	*///?} else {
	/*@ModifyArg(method = "renderNameTagInWorld", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/gui/Font;draw(Ljava/lang/String;FFI)I"), index = 0)
	private static String swoop$badge(String text, float x, float y, int color) {
		if (Badges.marked(text)) {
			Badges.drawGl(x, y, color);
		}
		return text;
	}
	*///?}
}
