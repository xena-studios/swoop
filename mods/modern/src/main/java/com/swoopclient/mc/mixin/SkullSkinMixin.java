package com.swoopclient.mc.mixin;

import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.renderer.blockentity.SkullBlockRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * 3D skin layers on player heads: which skin the head being drawn wears, and how far away it is.
 * {@link Skins3D} then draws its hat as it does a player's.
 */
@Mixin(SkullBlockRenderer.class)
public abstract class SkullSkinMixin {
	//? if >=1.17 {
	//? if >=1.21.6 {
	@Inject(method = "getPlayerSkinRenderType", at = @At("RETURN"))
	private static void swoop$skin(
			//? if >=1.21.11 {
			net.minecraft.resources.Identifier texture,
			//?} else {
			/*net.minecraft.resources.ResourceLocation texture,
			*///?}
			CallbackInfoReturnable<?> cir) {
		Skins3D.headType(cir.getReturnValue(), texture.toString());
	}
	//?} else {
	/*// 1.21.4 and 1.21.5: the overload that takes the head's own texture does the work.
	//? if >=1.21.4 {
	private static final String TYPE = "getRenderType(Lnet/minecraft/world/level/block/SkullBlock$Type;Lnet/minecraft/world/item/component/ResolvableProfile;Lnet/minecraft/resources/ResourceLocation;)Lnet/minecraft/client/renderer/RenderType;";
	//?} else {
	/^private static final String TYPE = "getRenderType";
	^///?}
	private static String swoop$texture;

	@Inject(method = TYPE, at = @At("HEAD"))
	private static void swoop$forget(CallbackInfoReturnable<?> cir) {
		swoop$texture = null;
	}

	// Only downloaded player skins are drawn translucent here.
	@ModifyArg(method = TYPE, at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/renderer/RenderType;entityTranslucent(Lnet/minecraft/resources/ResourceLocation;)Lnet/minecraft/client/renderer/RenderType;"))
	private static net.minecraft.resources.ResourceLocation swoop$skin(net.minecraft.resources.ResourceLocation texture) {
		swoop$texture = texture.toString();
		return texture;
	}

	@Inject(method = TYPE, at = @At("RETURN"))
	private static void swoop$remember(CallbackInfoReturnable<?> cir) {
		if (swoop$texture != null) {
			Skins3D.headType(cir.getReturnValue(), swoop$texture);
		}
	}
	*///?}

	//? if >=1.21.9 {
	private static final String DRAW = "submitSkull";
	//?} else {
	/*private static final String DRAW = "renderSkull";
	*///?}
	private static double swoop$distanceSq;

	@ModifyVariable(method = DRAW, at = @At("HEAD"), argsOnly = true)
	private static com.mojang.blaze3d.vertex.PoseStack swoop$where(com.mojang.blaze3d.vertex.PoseStack pose) {
		swoop$distanceSq = Skins3D.distanceSq(pose);
		return pose;
	}

	//? if >=1.21.9 {
	private static Object swoop$type;

	@ModifyVariable(method = DRAW, at = @At("HEAD"), argsOnly = true)
	//? if >=1.21.11 {
	private static net.minecraft.client.renderer.rendertype.RenderType swoop$head(net.minecraft.client.renderer.rendertype.RenderType type) {
	//?} else {
	/*private static net.minecraft.client.renderer.RenderType swoop$head(net.minecraft.client.renderer.RenderType type) {
	*///?}
		swoop$type = type;
		return type;
	}

	// Drawn later, from this state: SkullModelMixin reads the skin back then.
	@ModifyArg(method = DRAW, index = 1, at = @At(value = "INVOKE", target = SUBMIT))
	private static Object swoop$state(Object state) {
		Skins3D.headState(state, swoop$type, swoop$distanceSq);
		return state;
	}
	//? if >=26.3 {
	private static final String SUBMIT = "Lnet/minecraft/client/renderer/SubmitNodeCollector;submitModel(Lnet/minecraft/client/model/Model;Ljava/lang/Object;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/rendertype/RenderType;III)V";
	//?} else if >=1.21.11 {
	/*private static final String SUBMIT = "Lnet/minecraft/client/renderer/SubmitNodeCollector;submitModel(Lnet/minecraft/client/model/Model;Ljava/lang/Object;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/rendertype/RenderType;IIILnet/minecraft/client/renderer/feature/ModelFeatureRenderer$CrumblingOverlay;)V";
	*///?} else {
	/*private static final String SUBMIT = "Lnet/minecraft/client/renderer/SubmitNodeCollector;submitModel(Lnet/minecraft/client/model/Model;Ljava/lang/Object;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/RenderType;IIILnet/minecraft/client/renderer/feature/ModelFeatureRenderer$CrumblingOverlay;)V";
	*///?}
	//?} else {
	/*@ModifyVariable(method = DRAW, at = @At("HEAD"), argsOnly = true)
	private static net.minecraft.client.renderer.RenderType swoop$type(net.minecraft.client.renderer.RenderType type) {
		Skins3D.head(type, swoop$distanceSq);
		return type;
	}

	@Inject(method = DRAW, at = @At("RETURN"))
	private static void swoop$done(CallbackInfo ci) {
		Skins3D.noHead();
	}
	*///?}
	//?} else if >=1.15 {
	/*private static double swoop$distanceSq;

	@ModifyVariable(method = "renderSkull", at = @At("HEAD"), argsOnly = true)
	private static com.mojang.blaze3d.vertex.PoseStack swoop$where(com.mojang.blaze3d.vertex.PoseStack pose) {
		swoop$distanceSq = Skins3D.distanceSq(pose);
		Skins3D.noHead();
		return pose;
	}

	// Asked for while the head is being drawn; only downloaded player skins are drawn translucent.
	@ModifyArg(method = "getRenderType", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/renderer/RenderType;entityTranslucent(Lnet/minecraft/resources/ResourceLocation;)Lnet/minecraft/client/renderer/RenderType;"))
	private static net.minecraft.resources.ResourceLocation swoop$skin(net.minecraft.resources.ResourceLocation texture) {
		Skins3D.headTexture(texture.toString(), swoop$distanceSq);
		return texture;
	}

	@Inject(method = "renderSkull", at = @At("RETURN"))
	private static void swoop$done(CallbackInfo ci) {
		Skins3D.noHead();
	}
	*///?} else {
	/*private double swoop$distanceSq;

	@Inject(method = "renderSkull", at = @At("HEAD"))
	private void swoop$where(float x, float y, float z, net.minecraft.core.Direction side, float rotation,
			net.minecraft.world.level.block.SkullBlock.Type type, com.mojang.authlib.GameProfile profile, int breaking, float time, CallbackInfo ci) {
		swoop$distanceSq = x * x + y * y + z * z;
		Skins3D.noHead();
	}

	// The second texture bound is the head's (the first is the cracks of one being broken).
	@ModifyArg(method = "renderSkull", at = @At(value = "INVOKE", ordinal = 1,
			target = "Lnet/minecraft/client/renderer/blockentity/SkullBlockRenderer;bindTexture(Lnet/minecraft/resources/ResourceLocation;)V"))
	private net.minecraft.resources.ResourceLocation swoop$skin(net.minecraft.resources.ResourceLocation texture) {
		if (texture.getPath().startsWith("skins/")) { // a player's, not a mob's
			Skins3D.headTexture(texture.toString(), swoop$distanceSq);
		}
		return texture;
	}

	@Inject(method = "renderSkull", at = @At("RETURN"))
	private void swoop$done(CallbackInfo ci) {
		Skins3D.noHead();
	}
	*///?}
}
