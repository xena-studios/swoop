package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.Perf;
import net.minecraft.client.render.chunk.ChunkOcclusionDataBuilder;
import net.minecraft.util.math.Direction;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/**
 * perf.memory: the flood fill that works out which faces of a 16³ section can see each other
 * copied the Direction array once per step (thousands per chunk built, every frame for the
 * camera's section).
 */
@Mixin(ChunkOcclusionDataBuilder.class)
public abstract class ChunkOcclusionDataBuilderMixin {
	@Redirect(method = "getOpenFaces(I)Ljava/util/Set;", at = @At(value = "INVOKE", target = "Lnet/minecraft/util/math/Direction;values()[Lnet/minecraft/util/math/Direction;"))
	private Direction[] swoopPerf$directions() {
		return Perf.memory() ? Perf.DIRECTIONS : Direction.values();
	}
}
