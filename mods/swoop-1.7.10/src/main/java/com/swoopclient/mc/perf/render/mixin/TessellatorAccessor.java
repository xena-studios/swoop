package com.swoopclient.mc.perf.render.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;
import org.spongepowered.asm.mixin.gen.Invoker;

/** 1.7.10: the Tessellator's vertices and state, for perf.renderer's capture (Terrain1710). */
@Mixin(net.minecraft.client.render.Tessellator.class)
public interface TessellatorAccessor {
	@Accessor("array")
	int[] swoopPerf$array();

	@Accessor("arrayIdx")
	int swoopPerf$arrayIdx();

	@Accessor("count")
	int swoopPerf$count();

	@Accessor("format")
	int swoopPerf$format();

	@Accessor("hasTexture")
	boolean swoopPerf$hasTexture();

	@Accessor("hasColor")
	boolean swoopPerf$hasColor();

	@Accessor("hasLight")
	boolean swoopPerf$hasLight();

	@Accessor("tessellating")
	void swoopPerf$setTessellating(boolean tessellating);

	@Invoker("reset")
	void swoopPerf$reset();
}
