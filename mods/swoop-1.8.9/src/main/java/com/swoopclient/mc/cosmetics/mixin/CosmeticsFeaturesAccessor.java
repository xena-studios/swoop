package com.swoopclient.mc.cosmetics.mixin;

import net.minecraft.client.render.entity.LivingEntityRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

import java.util.List;

/** A renderer's layers, so the wings can be added to the player's. */
@Mixin(LivingEntityRenderer.class)
public interface CosmeticsFeaturesAccessor {
	@SuppressWarnings("rawtypes")
	@Accessor("features")
	List swoop$features();
}
