// Forge variant: Forge's Mixin (0.7.11, or 0.8.5 on 1.12.2) has no MixinExtras, so the
// MixinExtras injectors of src/main are plain @Redirects here. Keep the two in step.
package com.swoopclient.mc.skins.mixin;

import com.swoopclient.common.skins.SkinVoxels.Part;
import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.render.entity.model.SkullOverlayEntityModel;
import net.minecraft.client.render.model.ModelPart;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/**
 * The head model with a hat layer (player and zombie heads): on a player head, draws the hat as
 * cubes, from the same mesh as the player's own 3D hat (the cube sits at the same place).
 */
@Mixin(SkullOverlayEntityModel.class)
public abstract class SkinsSkullModelMixin {
	@Redirect(method = "render(Lnet/minecraft/entity/Entity;FFFFFF)V",
			at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/model/ModelPart;render(F)V"))
	private void swoop$hat(ModelPart hat, float scale) {
		if (Skins3D.skullSkin != null && Skins3D.render(hat, Part.HAT, Skins3D.skullSkin, scale)) {
			return;
		}
		hat.render(scale);
	}
}
