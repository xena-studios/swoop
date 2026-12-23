package com.swoopclient.mc.core.mixin;

import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.client.renderer.entity.layers.RenderLayer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Invoker;

/** A renderer's {@code addLayer}, so Swoop's wings can join the player's layers ({@link CosmeticsLayerMixin}). */
@Mixin(LivingEntityRenderer.class)
public interface LivingEntityRendererInvoker {
	@SuppressWarnings("rawtypes")
	@Invoker("addLayer")
	boolean swoop$addLayer(RenderLayer layer);
}
