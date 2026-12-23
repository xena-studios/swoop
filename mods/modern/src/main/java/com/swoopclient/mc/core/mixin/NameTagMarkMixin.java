package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.social.Badges;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
//? if >=1.21.2 {
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//?} else {
/*import org.spongepowered.asm.mixin.injection.ModifyArg;
*///?}

/**
 * The Swoop badge on name tags, part one (docs/core-social.md, hook 4): a Swoop player's name
 * tag gets room for the badge in front ({@link Badges#mark}); {@code NameTagDrawMixin} draws it.
 * Only the drawn text changes. From 1.21.2 the name tag is taken once per frame into the render
 * state ({@code getNameTag}); before, the renderer passes the display name to {@code renderNameTag}
 * (1.13 and 1.14: {@code renderNameTags}, as a string).
 */
//? if >=1.15 {
@Mixin(net.minecraft.client.renderer.entity.EntityRenderer.class)
//?} else {
/*@Mixin(net.minecraft.client.renderer.entity.LivingEntityRenderer.class)
*///?}
public abstract class NameTagMarkMixin {
	//? if >=1.21.2 {
	@Inject(method = "getNameTag", at = @At("RETURN"), cancellable = true)
	private void swoop$mark(net.minecraft.world.entity.Entity entity, CallbackInfoReturnable<Component> cir) {
		if (cir.getReturnValue() != null && Badges.shows(entity)) {
			cir.setReturnValue(Badges.mark(cir.getReturnValue()));
		}
	}
	//?} else if >=1.20.5 {
	/*@ModifyArg(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/renderer/entity/EntityRenderer;renderNameTag(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/network/chat/Component;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;IF)V"), index = 1)
	private net.minecraft.network.chat.Component swoop$mark(net.minecraft.world.entity.Entity entity, net.minecraft.network.chat.Component name,
			com.mojang.blaze3d.vertex.PoseStack pose, net.minecraft.client.renderer.MultiBufferSource buffers, int light, float partialTick) {
		return Badges.shows(entity) ? Badges.mark(name) : name;
	}
	*///?} else if >=1.16 {
	/*@ModifyArg(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/renderer/entity/EntityRenderer;renderNameTag(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/network/chat/Component;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V"), index = 1)
	private net.minecraft.network.chat.Component swoop$mark(net.minecraft.world.entity.Entity entity, net.minecraft.network.chat.Component name,
			com.mojang.blaze3d.vertex.PoseStack pose, net.minecraft.client.renderer.MultiBufferSource buffers, int light) {
		return Badges.shows(entity) ? Badges.mark(name) : name;
	}
	*///?} else if >=1.15 {
	/*@ModifyArg(method = "render", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/renderer/entity/EntityRenderer;renderNameTag(Lnet/minecraft/world/entity/Entity;Ljava/lang/String;Lcom/mojang/blaze3d/vertex/PoseStack;Lnet/minecraft/client/renderer/MultiBufferSource;I)V"), index = 1)
	private String swoop$mark(net.minecraft.world.entity.Entity entity, String name, com.mojang.blaze3d.vertex.PoseStack pose,
			net.minecraft.client.renderer.MultiBufferSource buffers, int light) {
		return Badges.shows(entity) ? Badges.mark(name) : name;
	}
	*///?} else {
	/*@ModifyArg(method = "renderName(Lnet/minecraft/world/entity/LivingEntity;DDD)V", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/renderer/entity/LivingEntityRenderer;renderNameTags(Lnet/minecraft/world/entity/Entity;DDDLjava/lang/String;D)V"), index = 4)
	private String swoop$mark(net.minecraft.world.entity.Entity entity, double x, double y, double z, String name, double distance) {
		return Badges.shows(entity) ? Badges.mark(name) : name;
	}
	*///?}
}
