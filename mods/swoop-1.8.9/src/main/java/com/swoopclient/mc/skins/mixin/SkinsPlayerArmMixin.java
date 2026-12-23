package com.swoopclient.mc.skins.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.client.render.entity.model.PlayerEntityModel;
import net.minecraft.client.render.model.ModelPart;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

/**
 * 1.9+: the first-person sleeves in 3D. From 1.9 the player renderer draws the arm and sleeve
 * itself (on 1.8 the model did, see SkinsPlayerEntityModelMixin). Listed only in the 1.9+ mixin
 * configs.
 */
@Mixin(PlayerEntityRenderer.class)
public abstract class SkinsPlayerArmMixin {
	@WrapOperation(method = {"renderRightArm", "renderLeftArm"},
			at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/model/ModelPart;render(F)V"))
	private void swoop$sleeve(ModelPart part, float scale, Operation<Void> original, AbstractClientPlayerEntity player) {
		PlayerEntityModel model = ((PlayerEntityRenderer) (Object) this).getModel();
		if ((part == model.rightSleeve || part == model.leftSleeve) && Skins3D.wants(player)
				&& Skins3D.render(part, Skins3D.sleeve(part == model.rightSleeve, "slim".equals(player.getModel())), player.getCapeId(), scale)) {
			return;
		}
		original.call(part, scale);
	}
}
