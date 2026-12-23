package com.swoopclient.mc.perf.mixin;

import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Invoker;

/**
 * 1.21.2+: whether a renderer culls its entity against the view at all (the ender dragon's and a
 * few others' don't). Before 1.21.2 that's the entity's own {@code noCulling} field. Listed only
 * from 1.21.2 (swoop.gradle.kts).
 */
@Mixin(EntityRenderer.class)
public interface EntityRendererInvoker {
	@Invoker("affectedByCulling")
	boolean swoopPerf$affectedByCulling(Entity entity);
}
