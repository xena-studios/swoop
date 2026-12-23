package com.swoopclient.mc.perf.render.mixin;

import com.swoopclient.mc.perf.render.Terrain189;
import com.swoopclient.mc.perf.render.RegionSlots;
import com.swoopclient.mc.perf.render.Slot;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.world.BuiltChunk;
import net.minecraft.client.world.ChunkAssemblyHelper;
import net.minecraft.util.math.BlockPos;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** perf.renderer bookkeeping: where a section's layers live, freed when it moves or goes away. */
@Mixin(BuiltChunk.class)
public abstract class BuiltChunkRegionMixin implements RegionSlots {
	@Unique
	private Slot[] swoopRender$slots;

	@Override
	public Slot[] swoop$regionSlots() {
		if (swoopRender$slots == null) {
			swoopRender$slots = new Slot[RenderLayer.values().length];
		}
		return swoopRender$slots;
	}

	/** The section was moved to a new position (the chunk grid follows the camera). */
	//? if >=1.9 {
	/*// 1.9+ calls this for every section whenever the grid is updated; only a real move counts.
	@Inject(method = "method_12427", at = @At("HEAD"))
	private void swoopRender$moved(int x, int y, int z, CallbackInfo ci) {
		BlockPos pos = ((BuiltChunk) (Object) this).getPos();
		if (swoopRender$slots != null && (x != pos.getX() || y != pos.getY() || z != pos.getZ())) {
			Terrain189.free((BuiltChunk) (Object) this);
		}
	}
	*///?} else {
	@Inject(method = "method_10160", at = @At("HEAD"))
	private void swoopRender$moved(BlockPos pos, CallbackInfo ci) {
		if (swoopRender$slots != null) {
			Terrain189.free((BuiltChunk) (Object) this);
		}
	}
	//?}

	@Inject(method = "delete", at = @At("HEAD"))
	private void swoopRender$deleted(CallbackInfo ci) {
		if (swoopRender$slots != null) {
			Terrain189.free((BuiltChunk) (Object) this);
		}
	}

	/** A rebuild finished: layers that are now empty get freed. */
	@Inject(method = "method_10159", at = @At("RETURN"))
	private void swoopRender$rebuilt(ChunkAssemblyHelper data, CallbackInfo ci) {
		if (swoopRender$slots != null) {
			Terrain189.rebuilt((BuiltChunk) (Object) this, data);
		}
	}
}
