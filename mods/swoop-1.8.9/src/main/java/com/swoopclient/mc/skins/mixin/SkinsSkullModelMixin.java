package com.swoopclient.mc.skins.mixin;

import com.llamalad7.mixinextras.injector.wrapoperation.Operation;
import com.llamalad7.mixinextras.injector.wrapoperation.WrapOperation;
import com.swoopclient.common.skins.SkinVoxels.Part;
import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.render.entity.model.SkullOverlayEntityModel;
import net.minecraft.client.render.model.ModelPart;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

/**
 * The head model with a hat layer (player and zombie heads): on a player head, draws the hat as
 * cubes, from the same mesh as the player's own 3D hat (the cube sits at the same place).
 */
@Mixin(SkullOverlayEntityModel.class)
public abstract class SkinsSkullModelMixin {
	@WrapOperation(method = "render(Lnet/minecraft/entity/Entity;FFFFFF)V",
			at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/model/ModelPart;render(F)V"))
	private void swoop$hat(ModelPart hat, float scale, Operation<Void> original) {
		if (Skins3D.skullSkin != null && Skins3D.render(hat, Part.HAT, Skins3D.skullSkin, scale)) {
			return;
		}
		original.call(hat, scale);
	}
}
