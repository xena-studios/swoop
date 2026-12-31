package com.swoopclient.mc.mixin;

import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.model.geom.ModelPart;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** 3D skin layers: as a player model is posed, which skin it's for and how far away it is. */
//? if >=1.21.2 {
//? if >=1.21.11 {
@Mixin(net.minecraft.client.model.player.PlayerModel.class)
//?} else {
/*@Mixin(net.minecraft.client.model.PlayerModel.class)
*///?}
//?} else {
/*@Mixin(net.minecraft.client.model.PlayerModel.class)
*///?}
public abstract class PlayerModelMixin {
	@Shadow
	@Final
	public ModelPart leftSleeve;
	@Shadow
	@Final
	public ModelPart rightSleeve;
	@Shadow
	@Final
	public ModelPart leftPants;
	@Shadow
	@Final
	public ModelPart rightPants;
	@Shadow
	@Final
	public ModelPart jacket;
	@Shadow
	@Final
	private boolean slim;

	//? if >=1.21.2 {
	private static boolean swoop$mine(int id) {
		net.minecraft.client.player.LocalPlayer you = net.minecraft.client.Minecraft.getInstance().player;
		return you != null && you.getId() == id;
	}
	//?}

	//? if >=1.21.9 {
	@Inject(method = "setupAnim(Lnet/minecraft/client/renderer/entity/state/AvatarRenderState;)V", at = @At("HEAD"))
	private void swoop$pose(net.minecraft.client.renderer.entity.state.AvatarRenderState state, CallbackInfo ci) {
		Skins3D.remember(((net.minecraft.client.model.HumanoidModel<?>) (Object) this).hat, jacket, leftSleeve, rightSleeve, leftPants, rightPants, slim);
		Skins3D.posing(state.skin.body().texturePath().toString(), state.distanceToCameraSq, slim, swoop$mine(state.id));
	}
	//?} else if >=1.21.2 {
	/*@Inject(method = "setupAnim(Lnet/minecraft/client/renderer/entity/state/PlayerRenderState;)V", at = @At("HEAD"))
	private void swoop$pose(net.minecraft.client.renderer.entity.state.PlayerRenderState state, CallbackInfo ci) {
		Skins3D.remember(((net.minecraft.client.model.HumanoidModel<?>) (Object) this).hat, jacket, leftSleeve, rightSleeve, leftPants, rightPants, slim);
		Skins3D.posing(state.skin.texture().toString(), state.distanceToCameraSq, slim, swoop$mine(state.id));
	}
	*///?} else if >=1.14 {
	/*// 1.14's setupAnim also takes the model scale.
	//? if >=1.15 {
	@Inject(method = "setupAnim(Lnet/minecraft/world/entity/LivingEntity;FFFFF)V", at = @At("HEAD"))
	private void swoop$pose(net.minecraft.world.entity.LivingEntity entity, float a, float b, float c, float d, float e, CallbackInfo ci) {
	//?} else {
	/^@Inject(method = "setupAnim(Lnet/minecraft/world/entity/LivingEntity;FFFFFF)V", at = @At("HEAD"))
	private void swoop$pose(net.minecraft.world.entity.LivingEntity entity, float a, float b, float c, float d, float e, float scale, CallbackInfo ci) {
	^///?}
		Skins3D.remember(((net.minecraft.client.model.HumanoidModel<?>) (Object) this).hat, jacket, leftSleeve, rightSleeve, leftPants, rightPants, slim);
		//? if >=1.20.2 {
		String skin = entity instanceof net.minecraft.client.player.AbstractClientPlayer
				? ((net.minecraft.client.player.AbstractClientPlayer) entity).getSkin().texture().toString() : null;
		//?} else {
		/^String skin = entity instanceof net.minecraft.client.player.AbstractClientPlayer
				? ((net.minecraft.client.player.AbstractClientPlayer) entity).getSkinTextureLocation().toString() : null;
		^///?}
		net.minecraft.world.phys.Vec3 cam = net.minecraft.client.Minecraft.getInstance().gameRenderer.getMainCamera().getPosition();
		Skins3D.posing(skin, entity.distanceToSqr(cam), slim, entity == net.minecraft.client.Minecraft.getInstance().player);
	}
	*///?} else {
	/*// 1.13: models aren't generic, setupAnim takes the entity last, and there's no camera object
	// (the camera is the entity it's looking from).
	@Inject(method = "render(FFFFFFLnet/minecraft/world/entity/Entity;)V", at = @At("HEAD"))
	private void swoop$pose(float a, float b, float c, float d, float e, float scale, net.minecraft.world.entity.Entity entity, CallbackInfo ci) {
		Skins3D.remember(((net.minecraft.client.model.HumanoidModel) (Object) this).hat, jacket, leftSleeve, rightSleeve, leftPants, rightPants, slim);
		String skin = entity instanceof net.minecraft.client.player.AbstractClientPlayer
				? ((net.minecraft.client.player.AbstractClientPlayer) entity).getSkinTextureLocation().toString() : null;
		net.minecraft.world.entity.Entity cam = net.minecraft.client.Minecraft.getInstance().getCameraEntity();
		Skins3D.posing(skin, cam == null ? 0 : entity.distanceToSqr(cam), slim, entity == net.minecraft.client.Minecraft.getInstance().player);
	}
	*///?}
}
