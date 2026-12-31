package com.swoopclient.mc.mixin;

import com.swoopclient.mc.tweaks.Hitboxes;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Hitboxes: vanilla's boxes in Swoop's colour for each kind of entity, with or without the eyes and the look direction. */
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

	// The third outline is the eyes' (after the entity's own and its seat's). No colour, no outline.
	@ModifyArg(method = "showHitboxes", at = @At(value = "INVOKE", ordinal = 2,
			target = "Lnet/minecraft/gizmos/GizmoStyle;stroke(I)Lnet/minecraft/gizmos/GizmoStyle;"))
	private int swoop$eyes(int argb) {
		return Hitboxes.hidesEyes() ? 0 : argb;
	}

	@ModifyArg(method = "showHitboxes", index = 2, at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/gizmos/Gizmos;arrow(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;I)Lnet/minecraft/gizmos/GizmoProperties;"))
	private int swoop$look(int argb) {
		return Hitboxes.hidesLook() ? 0 : argb;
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

	// A line of no length: nothing is drawn.
	@Redirect(method = EXTRACT, at = @At(value = "INVOKE", target = "Lnet/minecraft/world/entity/Entity;getViewVector(F)Lnet/minecraft/world/phys/Vec3;"))
	private net.minecraft.world.phys.Vec3 swoop$look(Entity entity, float partialTicks) {
		return Hitboxes.hidesLook() ? net.minecraft.world.phys.Vec3.ZERO : entity.getViewVector(partialTicks);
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

	//? if >=1.21.2 {
	@Redirect(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/ShapeRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;DDDDDDFFFF)V"))
	private static void swoop$eyes(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer,
			double x0, double y0, double z0, double x1, double y1, double z1, float r, float g, float b, float a) {
		if (!Hitboxes.hidesEyes()) {
			net.minecraft.client.renderer.ShapeRenderer.renderLineBox(pose, consumer, x0, y0, z0, x1, y1, z1, r, g, b, a);
		}
	}
	//?} else {
	/^@Redirect(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;DDDDDDFFFF)V"))
	private static void swoop$eyes(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer,
			double x0, double y0, double z0, double x1, double y1, double z1, float r, float g, float b, float a) {
		if (!Hitboxes.hidesEyes()) {
			net.minecraft.client.renderer.LevelRenderer.renderLineBox(pose, consumer, x0, y0, z0, x1, y1, z1, r, g, b, a);
		}
	}
	^///?}

	// A line of no length: nothing is drawn.
	@Redirect(method = "renderHitbox", at = @At(value = "INVOKE", target = "Lnet/minecraft/world/entity/Entity;getViewVector(F)Lnet/minecraft/world/phys/Vec3;"))
	private static net.minecraft.world.phys.Vec3 swoop$look(Entity entity, float partialTicks) {
		return Hitboxes.hidesLook() ? net.minecraft.world.phys.Vec3.ZERO : entity.getViewVector(partialTicks);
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

	// The third box: the entity's, a dragon's parts, then the eyes.
	@Redirect(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 2,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(DDDDDDFFFF)V"))
	private void swoop$eyes(double x0, double y0, double z0, double x1, double y1, double z1, float r, float g, float b, float a) {
		if (!Hitboxes.hidesEyes()) {
			net.minecraft.client.renderer.LevelRenderer.renderLineBox(x0, y0, z0, x1, y1, z1, r, g, b, a);
		}
	}

	// A line of no length: nothing is drawn.
	@Redirect(method = "renderHitbox", at = @At(value = "INVOKE", target = "Lnet/minecraft/world/entity/Entity;getViewVector(F)Lnet/minecraft/world/phys/Vec3;"))
	private net.minecraft.world.phys.Vec3 swoop$look(Entity entity, float partialTicks) {
		return Hitboxes.hidesLook() ? net.minecraft.world.phys.Vec3.ZERO : entity.getViewVector(partialTicks);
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

	@Redirect(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;DDDDDDFFFF)V"))
	private void swoop$eyes(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer,
			double x0, double y0, double z0, double x1, double y1, double z1, float r, float g, float b, float a) {
		if (!Hitboxes.hidesEyes()) {
			net.minecraft.client.renderer.LevelRenderer.renderLineBox(pose, consumer, x0, y0, z0, x1, y1, z1, r, g, b, a);
		}
	}

	// A line of no length: nothing is drawn.
	@Redirect(method = "renderHitbox", at = @At(value = "INVOKE", target = "Lnet/minecraft/world/entity/Entity;getViewVector(F)Lnet/minecraft/world/phys/Vec3;"))
	private net.minecraft.world.phys.Vec3 swoop$look(Entity entity, float partialTicks) {
		return Hitboxes.hidesLook() ? net.minecraft.world.phys.Vec3.ZERO : entity.getViewVector(partialTicks);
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

	@Redirect(method = "renderHitbox", at = @At(value = "INVOKE", ordinal = 0,
			target = "Lnet/minecraft/client/renderer/LevelRenderer;renderLineBox(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;DDDDDDFFFF)V"))
	private static void swoop$eyes(com.mojang.blaze3d.vertex.PoseStack pose, com.mojang.blaze3d.vertex.VertexConsumer consumer,
			double x0, double y0, double z0, double x1, double y1, double z1, float r, float g, float b, float a) {
		if (!Hitboxes.hidesEyes()) {
			net.minecraft.client.renderer.LevelRenderer.renderLineBox(pose, consumer, x0, y0, z0, x1, y1, z1, r, g, b, a);
		}
	}

	// A line of no length: nothing is drawn.
	@Redirect(method = "renderHitbox", at = @At(value = "INVOKE", target = "Lnet/minecraft/world/entity/Entity;getViewVector(F)Lnet/minecraft/world/phys/Vec3;"))
	private static net.minecraft.world.phys.Vec3 swoop$look(Entity entity, float partialTicks) {
		return Hitboxes.hidesLook() ? net.minecraft.world.phys.Vec3.ZERO : entity.getViewVector(partialTicks);
	}
	*///?}
}
