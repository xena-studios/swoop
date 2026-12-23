package com.swoopclient.mc.mixin;

//? if >=1.15 <1.21 {
/*import com.mojang.blaze3d.vertex.PoseStack;
*///?}
import com.swoopclient.mc.tweaks.Tweaks;
//? if >=1.15 {
import net.minecraft.client.renderer.ScreenEffectRenderer;
//?}
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Low Fire (the burning overlay lower and fainter) and Clear Water (no underwater overlay). */
//? if >=1.15 {
@Mixin(ScreenEffectRenderer.class)
//?} else {
/*@Mixin(net.minecraft.client.renderer.ItemInHandRenderer.class)
*///?}
public abstract class TweaksScreenEffectMixin {
	//? if >=26.2 {
	/** Each fire quad's own matrix (vanilla resets it from the base pose for the next one). */
	@Inject(method = "buildFireQuad", at = @At("HEAD"))
	private static void swoop$fireDown(net.minecraft.client.renderer.texture.TextureAtlasSprite sprite,
			com.mojang.blaze3d.vertex.VertexConsumer builder, org.joml.Matrix4f pose, CallbackInfo ci) {
		float down = Tweaks.fireOffset();
		if (down != 0) {
			pose.translateLocal(0, -down, 0);
		}
	}

	@ModifyArg(method = "buildFireQuad", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/renderer/ScreenEffectRenderer;buildSpriteQuad(Lcom/mojang/blaze3d/vertex/VertexConsumer;Lorg/joml/Matrix4f;Lnet/minecraft/client/renderer/texture/TextureAtlasSprite;FFFFFI)V"), index = 8)
	private static int swoop$fireAlpha(int argb) {
		return Math.round((argb >>> 24) * Tweaks.fireAlpha()) << 24 | (argb & 0xFFFFFF);
	}

	@Inject(method = "submitWater", at = @At("HEAD"), cancellable = true)
	private static void swoop$water(CallbackInfo ci) {
		if (Tweaks.clearWater.isActive() && Tweaks.removeOverlay.isOn()) {
			ci.cancel();
		}
	}
	//?} else if >=1.21 {
	/*@Inject(method = "renderFire", at = @At("HEAD"))
	//? if >=1.21.9 {
	private static void swoop$fireDown(com.mojang.blaze3d.vertex.PoseStack pose, net.minecraft.client.renderer.MultiBufferSource buffers,
			net.minecraft.client.renderer.texture.TextureAtlasSprite sprite, CallbackInfo ci) {
	//?} else if >=1.21.4 {
	/^private static void swoop$fireDown(com.mojang.blaze3d.vertex.PoseStack pose, net.minecraft.client.renderer.MultiBufferSource buffers, CallbackInfo ci) {
	^///?} else {
	/^private static void swoop$fireDown(net.minecraft.client.Minecraft client, com.mojang.blaze3d.vertex.PoseStack pose, CallbackInfo ci) {
	^///?}
		pose.pushPose();
		pose.translate(0, -Tweaks.fireOffset(), 0);
	}

	@Inject(method = "renderFire", at = @At("RETURN"))
	//? if >=1.21.9 {
	private static void swoop$fireDone(com.mojang.blaze3d.vertex.PoseStack pose, net.minecraft.client.renderer.MultiBufferSource buffers,
			net.minecraft.client.renderer.texture.TextureAtlasSprite sprite, CallbackInfo ci) {
	//?} else if >=1.21.4 {
	/^private static void swoop$fireDone(com.mojang.blaze3d.vertex.PoseStack pose, net.minecraft.client.renderer.MultiBufferSource buffers, CallbackInfo ci) {
	^///?} else {
	/^private static void swoop$fireDone(net.minecraft.client.Minecraft client, com.mojang.blaze3d.vertex.PoseStack pose, CallbackInfo ci) {
	^///?}
		pose.popPose();
	}

	@ModifyArg(method = "renderFire", at = @At(value = "INVOKE",
			target = "Lcom/mojang/blaze3d/vertex/VertexConsumer;setColor(FFFF)Lcom/mojang/blaze3d/vertex/VertexConsumer;"), index = 3)
	private static float swoop$fireAlpha(float a) {
		return a * Tweaks.fireAlpha();
	}

	@Inject(method = "renderWater", at = @At("HEAD"), cancellable = true)
	private static void swoop$water(CallbackInfo ci) {
		if (Tweaks.clearWater.isActive() && Tweaks.removeOverlay.isOn()) {
			ci.cancel();
		}
	}
	*///?} else if <1.15 {
	/*@Inject(method = "renderFire", at = @At("HEAD"))
	private void swoop$fireDown(CallbackInfo ci) {
		com.mojang.blaze3d.platform.GlStateManager.pushMatrix();
		com.mojang.blaze3d.platform.GlStateManager.translatef(0, -Tweaks.fireOffset(), 0);
	}

	@Inject(method = "renderFire", at = @At("RETURN"))
	private void swoop$fireDone(CallbackInfo ci) {
		com.mojang.blaze3d.platform.GlStateManager.popMatrix();
	}

	@ModifyArg(method = "renderFire", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lcom/mojang/blaze3d/platform/GlStateManager;color4f(FFFF)V"), index = 3)
	private float swoop$fireAlpha(float a) {
		return a * Tweaks.fireAlpha();
	}

	@Inject(method = "renderWater", at = @At("HEAD"), cancellable = true)
	private void swoop$water(CallbackInfo ci) {
		if (Tweaks.clearWater.isActive() && Tweaks.removeOverlay.isOn()) {
			ci.cancel();
		}
	}
	*///?} else {
	/*@Inject(method = "renderFire", at = @At("HEAD"))
	private static void swoop$fireDown(net.minecraft.client.Minecraft client, PoseStack pose, CallbackInfo ci) {
		pose.pushPose();
		pose.translate(0, -Tweaks.fireOffset(), 0);
	}

	@Inject(method = "renderFire", at = @At("RETURN"))
	private static void swoop$fireDone(net.minecraft.client.Minecraft client, PoseStack pose, CallbackInfo ci) {
		pose.popPose();
	}

	@ModifyArg(method = "renderFire", at = @At(value = "INVOKE",
			target = "Lcom/mojang/blaze3d/vertex/VertexConsumer;color(FFFF)Lcom/mojang/blaze3d/vertex/VertexConsumer;"), index = 3)
	private static float swoop$fireAlpha(float a) {
		return a * Tweaks.fireAlpha();
	}

	@Inject(method = "renderWater", at = @At("HEAD"), cancellable = true)
	private static void swoop$water(CallbackInfo ci) {
		if (Tweaks.clearWater.isActive() && Tweaks.removeOverlay.isOn()) {
			ci.cancel();
		}
	}
	*///?}
}
