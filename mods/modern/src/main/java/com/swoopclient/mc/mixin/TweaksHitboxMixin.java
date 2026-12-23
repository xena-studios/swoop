package com.swoopclient.mc.mixin;

import com.swoopclient.mc.tweaks.Hitboxes;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Hitboxes: vanilla's boxes in Swoop's colour for each kind of entity. */
//? if >=1.21.11 {
@Mixin(net.minecraft.client.renderer.debug.EntityHitboxDebugRenderer.class)
//?} else if >=1.21.5 {
/*@Mixin(net.minecraft.client.renderer.entity.EntityRenderer.class)
*///?} else {
/*@Mixin(net.minecraft.client.renderer.entity.EntityRenderDispatcher.class)
*///?}
public abstract class TweaksHitboxMixin {
	//? if >=1.21.11 {
	@Inject(method = "showHitboxes", at = @At("HEAD"))
	private void swoop$begin(Entity entity, float partialTicks, boolean server, CallbackInfo ci) {
		Hitboxes.drawing = entity;
	}

	@Inject(method = "showHitboxes", at = @At("RETURN"))
	private void swoop$end(Entity entity, float partialTicks, boolean server, CallbackInfo ci) {
		Hitboxes.drawing = null;
	}

	@ModifyArg(method = "showHitboxes", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/gizmos/GizmoStyle;stroke(I)Lnet/minecraft/gizmos/GizmoStyle;"))
	private int swoop$colour(int argb) {
		return Hitboxes.colour(argb);
	}
	//?} else if >=1.21.5 {
	/*// The entity's own box is the second HitboxRenderState made (the first is the server's, in singleplayer).
	private static final String EXTRACT = "extractHitboxes(Lnet/minecraft/world/entity/Entity;FZ)Lnet/minecraft/client/renderer/entity/state/HitboxesRenderState;";
	private static final String BOX = "Lnet/minecraft/client/renderer/entity/state/HitboxRenderState;<init>(DDDDDDFFF)V";

	@Inject(method = EXTRACT, at = @At("HEAD"))
	private void swoop$begin(Entity entity, float partialTicks, boolean server, org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable<?> cir) {
		Hitboxes.drawing = entity;
	}

	@Inject(method = EXTRACT, at = @At("RETURN"))
	private void swoop$end(Entity entity, float partialTicks, boolean server, org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable<?> cir) {
		Hitboxes.drawing = null;
	}

	@ModifyArg(method = EXTRACT, at = @At(value = "INVOKE", ordinal = 1, target = BOX), index = 6)
	private float swoop$r(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >> 16 & 255) / 255f;
	}

	@ModifyArg(method = EXTRACT, at = @At(value = "INVOKE", ordinal = 1, target = BOX), index = 7)
	private float swoop$g(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >> 8 & 255) / 255f;
	}

	@ModifyArg(method = EXTRACT, at = @At(value = "INVOKE", ordinal = 1, target = BOX), index = 8)
	private float swoop$b(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) & 255) / 255f;
	}
	*///?} else if >=1.21 {
	/*// Only the entity's own (white) box; the server-side one (green, singleplayer) stays vanilla's.
	//? if >=1.21.2 {
	private static final String BOX = "Lnet/minecraft/client/renderer/ShapeRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/phys/AABB;FFFF)V";
	//?} else {
	/^private static final String BOX = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/phys/AABB;FFFF)V";
	^///?}

	@Inject(method = "renderHitbox", at = @At("HEAD"))
	private static void swoop$begin(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer, Entity entity,
			float partialTicks, float r, float g, float b, CallbackInfo ci) {
		Hitboxes.drawing = r == 1 && g == 1 && b == 1 ? entity : null;
	}

	@Inject(method = "renderHitbox", at = @At("RETURN"))
	private static void swoop$end(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer, Entity entity,
			float partialTicks, float r, float g, float b, CallbackInfo ci) {
		Hitboxes.drawing = null;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0, target = BOX), index = 3)
	private static float swoop$r(float v) {
		return Hitboxes.drawing == null ? v : (Hitboxes.colour(0xFFFFFFFF) >> 16 & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0, target = BOX), index = 4)
	private static float swoop$g(float v) {
		return Hitboxes.drawing == null ? v : (Hitboxes.colour(0xFFFFFFFF) >> 8 & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0, target = BOX), index = 5)
	private static float swoop$b(float v) {
		return Hitboxes.drawing == null ? v : (Hitboxes.colour(0xFFFFFFFF) & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0, target = BOX), index = 6)
	private static float swoop$a(float v) {
		return Hitboxes.drawing == null ? v : (Hitboxes.colour(0xFFFFFFFF) >>> 24) / 255f;
	}
	*///?} else if <1.15 {
	/*// 1.14: drawn with GL, the entity's box first (renderLineBox's colour is its last four arguments).
	@Inject(method = "renderHitbox", at = @At("HEAD"))
	private void swoop$begin(Entity entity, double x, double y, double z, float yaw, float partialTicks, CallbackInfo ci) {
		Hitboxes.drawing = entity;
	}

	@Inject(method = "renderHitbox", at = @At("RETURN"))
	private void swoop$end(Entity entity, double x, double y, double z, float yaw, float partialTicks, CallbackInfo ci) {
		Hitboxes.drawing = null;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(DDDDDDFFFF)V"), index = 6)
	private float swoop$r(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >> 16 & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(DDDDDDFFFF)V"), index = 7)
	private float swoop$g(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >> 8 & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(DDDDDDFFFF)V"), index = 8)
	private float swoop$b(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(DDDDDDFFFF)V"), index = 9)
	private float swoop$a(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >>> 24) / 255f;
	}
	*///?} else if <1.17 {
	/*// 1.15 and 1.16: an instance method; the entity's box goes through renderBox (no alpha).
	@Inject(method = "renderHitbox", at = @At("HEAD"))
	private void swoop$begin(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer, Entity entity, float partialTicks, CallbackInfo ci) {
		Hitboxes.drawing = entity;
	}

	@Inject(method = "renderHitbox", at = @At("RETURN"))
	private void swoop$end(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer, Entity entity, float partialTicks, CallbackInfo ci) {
		Hitboxes.drawing = null;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/entity/EntityRenderDispatcher;renderBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;FFF)V"), index = 3)
	private float swoop$r(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >> 16 & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/entity/EntityRenderDispatcher;renderBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;FFF)V"), index = 4)
	private float swoop$g(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >> 8 & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/entity/EntityRenderDispatcher;renderBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/entity/Entity;FFF)V"), index = 5)
	private float swoop$b(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) & 255) / 255f;
	}
	*///?} else {
	/*@Inject(method = "renderHitbox", at = @At("HEAD"))
	private static void swoop$begin(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer, Entity entity, float partialTicks, CallbackInfo ci) {
		Hitboxes.drawing = entity;
	}

	@Inject(method = "renderHitbox", at = @At("RETURN"))
	private static void swoop$end(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer, Entity entity, float partialTicks, CallbackInfo ci) {
		Hitboxes.drawing = null;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/phys/AABB;FFFF)V"), index = 3)
	private static float swoop$r(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >> 16 & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/phys/AABB;FFFF)V"), index = 4)
	private static float swoop$g(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >> 8 & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/phys/AABB;FFFF)V"), index = 5)
	private static float swoop$b(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) & 255) / 255f;
	}

	@ModifyArg(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;Lnet/minecraft/world/phys/AABB;FFFF)V"), index = 6)
	private static float swoop$a(float v) {
		return (Hitboxes.colour(0xFFFFFFFF) >>> 24) / 255f;
	}
	*///?}
}
