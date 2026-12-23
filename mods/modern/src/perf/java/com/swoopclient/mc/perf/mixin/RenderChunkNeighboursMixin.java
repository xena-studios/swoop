package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.ChunkTweaks;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//? if >=1.15 {
import net.minecraft.client.renderer.chunk.ChunkRenderDispatcher;
//?} else {
/*import net.minecraft.client.renderer.chunk.RenderChunk;
*///?}

/**
 * perf.chunks: whether a section's four neighbouring chunk columns are loaded, once per tick.
 * The visibility search asks this for every section it reaches, from each side it reaches it
 * (four chunk lookups each time), every frame the camera turns: a quarter to a third of the client
 * thread in the benchmark (docs/perf.md, "1.14 and 1.15"). Columns load and unload between ticks,
 * so the answer is kept for the rest of the tick, and forgotten when the section moves.
 */
//? if >=1.15 {
@Mixin(ChunkRenderDispatcher.RenderChunk.class)
//?} else {
/*@Mixin(RenderChunk.class)
*///?}
public abstract class RenderChunkNeighboursMixin implements ChunkTweaks.Neighbours {
	@Unique
	private Object[] swoop$near; // made on first use (Forge 1.17's Mixin can't copy array initialisers)
	@Unique
	private int swoop$nearEpoch = -1;
	@Unique
	private int swoop$neighboursTick = -1;
	@Unique
	private boolean swoop$neighbours;

	@Inject(method = "hasAllNeighbors", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cachedNeighbours(CallbackInfoReturnable<Boolean> cir) {
		if (swoop$neighboursTick == ChunkTweaks.tickStamp() && ChunkTweaks.on()) {
			cir.setReturnValue(swoop$neighbours);
		}
	}

	@Inject(method = "hasAllNeighbors", at = @At("RETURN"))
	private void swoopPerf$storeNeighbours(CallbackInfoReturnable<Boolean> cir) {
		if (ChunkTweaks.on()) {
			swoop$neighbours = cir.getReturnValueZ();
			swoop$neighboursTick = ChunkTweaks.tickStamp();
		}
	}

	@Inject(method = "setOrigin", at = @At("HEAD"))
	private void swoopPerf$moved(int x, int y, int z, CallbackInfo ci) {
		swoop$neighboursTick = -1;
		ChunkTweaks.sectionMoved();
	}

	@Override
	public Object[] swoop$neighbours() {
		if (swoop$near == null) {
			swoop$near = new Object[6];
			swoop$nearEpoch = -1; // filled with UNKNOWN by ChunkTweaks.neighbour
		}
		return swoop$near;
	}

	@Override
	public int swoop$neighboursEpoch() {
		return swoop$nearEpoch;
	}

	@Override
	public void swoop$setNeighboursEpoch(int epoch) {
		swoop$nearEpoch = epoch;
	}
}
