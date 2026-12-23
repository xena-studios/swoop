package com.swoopclient.mc.cosmetics.mixin;

import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.client.render.entity.model.BiPedModel;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/**
 * 1.7.10's version of the 1.8.9 accessor (same file in mods/swoop-1.8.9). 1.7.10 has no feature
 * layers; the wings need the player model's body to follow its pose.
 */
@Mixin(PlayerEntityRenderer.class)
public interface CosmeticsFeaturesAccessor {
	@Accessor("field_2133")
	BiPedModel swoop$model();
}
