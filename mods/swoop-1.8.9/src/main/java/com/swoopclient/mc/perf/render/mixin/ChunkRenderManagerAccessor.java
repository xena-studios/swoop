package com.swoopclient.mc.perf.render.mixin;

import net.minecraft.client.render.world.AbstractChunkRenderManager;
import net.minecraft.client.world.BuiltChunk;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

import java.util.List;

@Mixin(AbstractChunkRenderManager.class)
public interface ChunkRenderManagerAccessor {
	@Accessor("helpers")
	List<BuiltChunk> swoopRender$visible();

	@Accessor("viewX")
	double swoopRender$viewX();

	@Accessor("viewY")
	double swoopRender$viewY();

	@Accessor("viewZ")
	double swoopRender$viewZ();

	@Accessor("field_10667")
	boolean swoopRender$ready();
}
