package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.cosmetics.Emoting;
import net.minecraft.client.model.HumanoidModel;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Emotes: moves a player's head, arms and legs after the game has posed them. On the humanoid
 * model, so worn armour (which poses itself the same way from 1.21.2, and copies the player's
 * before) moves too; {@code PlayerModel} copies the sleeves and trousers after this.
 */
@Mixin(HumanoidModel.class)
public abstract class EmotePoseMixin {
	//? if >=1.21.9 {
	@Inject(method = "setupAnim(Lnet/minecraft/client/renderer/entity/state/HumanoidRenderState;)V", at = @At("TAIL"))
	private void swoop$emote(net.minecraft.client.renderer.entity.state.HumanoidRenderState state, CallbackInfo ci) {
		if (state instanceof net.minecraft.client.renderer.entity.state.AvatarRenderState) {
			swoop$pose(((net.minecraft.client.renderer.entity.state.AvatarRenderState) state).id);
		}
	}
	//?} else if >=1.21.2 {
	/*@Inject(method = "setupAnim(Lnet/minecraft/client/renderer/entity/state/HumanoidRenderState;)V", at = @At("TAIL"))
	private void swoop$emote(net.minecraft.client.renderer.entity.state.HumanoidRenderState state, CallbackInfo ci) {
		if (state instanceof net.minecraft.client.renderer.entity.state.PlayerRenderState) {
			swoop$pose(((net.minecraft.client.renderer.entity.state.PlayerRenderState) state).id);
		}
	}
	*///?} else if >=1.15 {
	/*@Inject(method = "setupAnim(Lnet/minecraft/world/entity/LivingEntity;FFFFF)V", at = @At("TAIL"))
	private void swoop$emote(net.minecraft.world.entity.LivingEntity entity, float a, float b, float c, float d, float e, CallbackInfo ci) {
		Emoting.pose((HumanoidModel<?>) (Object) this, entity);
	}
	*///?} else if >=1.14 {
	/*@Inject(method = "setupAnim(Lnet/minecraft/world/entity/LivingEntity;FFFFFF)V", at = @At("TAIL"))
	private void swoop$emote(net.minecraft.world.entity.LivingEntity entity, float a, float b, float c, float d, float e, float scale, CallbackInfo ci) {
		Emoting.pose((HumanoidModel<?>) (Object) this, entity);
	}
	*///?} else {
	/*@Inject(method = "setupAnim(FFFFFFLnet/minecraft/world/entity/Entity;)V", at = @At("TAIL"))
	private void swoop$emote(float a, float b, float c, float d, float e, float scale, net.minecraft.world.entity.Entity entity, CallbackInfo ci) {
		Emoting.pose((HumanoidModel) (Object) this, entity);
	}
	*///?}

	//? if >=1.21.2 {
	private void swoop$pose(int entityId) {
		net.minecraft.client.multiplayer.ClientLevel level = net.minecraft.client.Minecraft.getInstance().level;
		if (level != null) {
			Emoting.pose((HumanoidModel<?>) (Object) this, level.getEntity(entityId));
		}
	}
	//?}
}
