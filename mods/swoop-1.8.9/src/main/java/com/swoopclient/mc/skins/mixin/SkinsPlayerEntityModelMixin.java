package com.swoopclient.mc.skins.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.swoopclient.common.skins.SkinVoxels.Part;
import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.entity.model.PlayerEntityModel;
import net.minecraft.client.render.model.ModelPart;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;

/** Swaps the jacket, sleeves and trousers for their 3D versions, in the world and in first person. */
@Mixin(PlayerEntityModel.class)
public abstract class SkinsPlayerEntityModelMixin {
	private static final String PART_RENDER = "Lnet/minecraft/client/render/model/ModelPart;render(F)V";

	@Shadow
	private boolean thinArms;

	@WrapOperation(method = "render(Lnet/minecraft/entity/Entity;FFFFFF)V",
			at = @At(value = "INVOKE", target = PART_RENDER))
	private void swoop$outerLayer(ModelPart part, float scale, Operation<Void> original,
			Entity entity, float a, float b, float c, float d, float e, float f) {
		Part which = swoop$part(part);
		if (which != null && Skins3D.wants(entity)
				&& Skins3D.render(part, which, ((AbstractClientPlayerEntity) entity).getCapeId(), scale)) {
			return;
		}
		original.call(part, scale);
	}

	// 1.9+ draws the first-person sleeves in the player renderer (SkinsPlayerArmMixin).
	//? if <1.9 {
	@WrapOperation(method = {"renderRightArm", "renderLeftArm"}, at = @At(value = "INVOKE", target = PART_RENDER))
	private void swoop$sleeve(ModelPart part, float scale, Operation<Void> original) {
		PlayerEntityModel self = (PlayerEntityModel) (Object) this;
		if (part == self.rightSleeve || part == self.leftSleeve) {
			AbstractClientPlayerEntity player = MinecraftClient.getInstance().player;
			if (player != null && Skins3D.wants(player)
					&& Skins3D.render(part, swoop$part(part), player.getCapeId(), scale)) {
				return;
			}
		}
		original.call(part, scale);
	}
	//?}

	private Part swoop$part(ModelPart part) {
		PlayerEntityModel self = (PlayerEntityModel) (Object) this;
		if (part == self.jacket) {
			return Part.JACKET;
		}
		if (part == self.rightPants) {
			return Part.RIGHT_PANTS;
		}
		if (part == self.leftPants) {
			return Part.LEFT_PANTS;
		}
		if (part == self.rightSleeve) {
			return Skins3D.sleeve(true, thinArms);
		}
		if (part == self.leftSleeve) {
			return Skins3D.sleeve(false, thinArms);
		}
		return null;
	}
}
