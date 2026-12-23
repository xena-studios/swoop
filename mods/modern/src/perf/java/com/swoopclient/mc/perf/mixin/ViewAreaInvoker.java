package com.swoopclient.mc.perf.mixin;

import net.minecraft.client.renderer.ViewArea;
import net.minecraft.client.renderer.chunk.ChunkRenderDispatcher;
import net.minecraft.core.BlockPos;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Invoker;

/** The view area's section lookup by position (protected), for {@link LevelRendererNeighboursMixin}. 1.17 only. */
@Mixin(ViewArea.class)
public interface ViewAreaInvoker {
	@Invoker("getRenderChunkAt")
	ChunkRenderDispatcher.RenderChunk swoopPerf$getRenderChunkAt(BlockPos pos);
}
