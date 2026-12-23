package com.swoopclient.mc.skins.mixin;

// Forge variant: Forge's Mixin (0.7.11, or 0.8.5 on 1.12.2) has no MixinExtras, so the
// MixinExtras injector of src/main is a plain @Redirect here. Keep the two in step.

import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.client.render.entity.model.PlayerEntityModel;
import net.minecraft.client.render.model.ModelPart;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/**
 * 1.9+: the first-person sleeves in 3D. From 1.9 the player renderer draws the arm and sleeve
 * itself (on 1.8 the model did, see SkinsPlayerEntityModelMixin). Listed only in the 1.9+ mixin
 * configs.
 */
@Mixin(PlayerEntityRenderer.class)
public abstract class SkinsPlayerArmMixin {
	@Redirect(method = {"renderRightArm", "renderLeftArm"},
			at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/model/ModelPart;render(F)V"))
	private void swoop$sleeve(ModelPart part, float scale, AbstractClientPlayerEntity player) {
		PlayerEntityModel model = ((PlayerEntityRenderer) (Object) this).getModel();
		if ((part == model.rightSleeve || part == model.leftSleeve) && Skins3D.wants(player)
				&& Skins3D.render(part, Skins3D.sleeve(part == model.rightSleeve, "slim".equals(player.getModel())), player.getCapeId(), scale)) {
			return;
		}
		part.render(scale);
	}
}
