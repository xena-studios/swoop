package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.ChunkTweaks;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.LevelRenderer;
import net.minecraft.client.renderer.ViewArea;
import net.minecraft.client.renderer.chunk.ChunkRenderDispatcher;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * perf.chunks on 1.17: the visibility search's step to a neighbouring section. Vanilla finds the
 * neighbour by its position each time (a division and two modulos into the view area's grid, and
 * a read from that grid), for each of six sides of every section it reaches, every frame the
 * camera turns: in the benchmark town that lookup was the single biggest cost on the client thread
 * once entity culling is on (docs/perf.md, "Forge 1.17.1"). Each section remembers its six
 * neighbours instead ({@link ChunkTweaks#neighbour}) until the view area moves a section. The
 * distance and height checks still run each time, as vanilla's do, so the result is the same.
 * Listed for 1.17 only (swoop.gradle.kts).
 */
@Mixin(LevelRenderer.class)
public abstract class LevelRendererNeighboursMixin {
	@Shadow
	private ClientLevel level;
	@Shadow
	private ViewArea viewArea;
	@Shadow
	private int lastViewDistance;

	@Inject(method = "getRelativeFrom", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cachedNeighbour(BlockPos camera, ChunkRenderDispatcher.RenderChunk chunk, Direction side,
			CallbackInfoReturnable<ChunkRenderDispatcher.RenderChunk> cir) {
		if (!ChunkTweaks.on()) {
			return;
		}
		BlockPos origin = chunk.getRelativeOrigin(side);
		int reach = lastViewDistance * 16;
		if (Math.abs(camera.getX() - origin.getX()) > reach || origin.getY() < level.getMinBuildHeight()
				|| origin.getY() >= level.getMaxBuildHeight() || Math.abs(camera.getZ() - origin.getZ()) > reach) {
			cir.setReturnValue(null);
			return;
		}
		ChunkTweaks.Neighbours n = (ChunkTweaks.Neighbours) chunk;
		Object known = ChunkTweaks.neighbour(n, side.ordinal());
		if (known == ChunkTweaks.UNKNOWN) {
			known = ((ViewAreaInvoker) viewArea).swoopPerf$getRenderChunkAt(origin);
			ChunkTweaks.remember(n, side.ordinal(), known);
		}
		cir.setReturnValue((ChunkRenderDispatcher.RenderChunk) known);
	}
}
