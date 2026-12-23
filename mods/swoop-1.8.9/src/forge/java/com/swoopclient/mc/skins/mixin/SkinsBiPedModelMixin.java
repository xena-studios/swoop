// Forge variant: Forge's Mixin (0.7.11, or 0.8.5 on 1.12.2) has no MixinExtras, so the
// MixinExtras injectors of src/main are plain @Redirects here. Keep the two in step.
package com.swoopclient.mc.skins.mixin;

import org.spongepowered.asm.mixin.injection.Redirect;
import com.swoopclient.common.skins.SkinVoxels.Part;
import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.entity.model.BiPedModel;
//? if >=1.8 {
import net.minecraft.client.render.entity.model.PlayerEntityModel;
//?}
import net.minecraft.client.render.model.ModelPart;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;

/** The hat layer lives on the biped model (zombies have one too): only players get 3D hats. */
@Mixin(BiPedModel.class)
public abstract class SkinsBiPedModelMixin {
	@Redirect(method = "render(Lnet/minecraft/entity/Entity;FFFFFF)V",
			at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/model/ModelPart;render(F)V"))
	private void swoop$hat(ModelPart part, float scale,
			Entity entity, float a, float b, float c, float d, float e, float f) {
		Object self = this;
		if (Skins3D.playerModel(self) && part == ((BiPedModel) self).hat && Skins3D.wants(entity)
				&& Skins3D.render(part, Part.HAT, ((AbstractClientPlayerEntity) entity).getCapeId(), scale)) {
			return;
		}
		part.render(scale);
	}
}
