package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.ChunkTweaks;
import com.swoopclient.mc.perf.Perf;
import net.minecraft.client.render.CameraView;
import net.minecraft.client.render.WorldRenderer;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.entity.Entity;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Direction;
import net.minecraft.world.chunk.Chunk;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

import java.util.Set;

/** perf.chunks (see {@link ChunkTweaks}) and perf.memory hooks in the world renderer. */
@Mixin(WorldRenderer.class)
public abstract class WorldRendererChunksMixin {
	@Shadow
	private ClientWorld world;

	@Inject(method = "getOpenChunkFaces", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cachedFaces(BlockPos pos, CallbackInfoReturnable<Set<Direction>> cir) {
		if (ChunkTweaks.on()) {
			Set<Direction> cached = ChunkTweaks.cachedFaces(world, pos);
			if (cached != null) {
				cir.setReturnValue(cached);
			}
		}
	}

	@Inject(method = "getOpenChunkFaces", at = @At("RETURN"))
	private void swoopPerf$storeFaces(BlockPos pos, CallbackInfoReturnable<Set<Direction>> cir) {
		if (ChunkTweaks.on()) {
			ChunkTweaks.storeFaces(world, pos, cir.getReturnValue());
		}
	}

	/** perf.memory: no array copy per visible section per frame. */
	@Redirect(method = "setupTerrain", at = @At(value = "INVOKE", target = "Lnet/minecraft/util/math/Direction;values()[Lnet/minecraft/util/math/Direction;"))
	private Direction[] swoopPerf$directions() {
		return Perf.memory() ? Perf.DIRECTIONS : Direction.values();
	}

	@Inject(method = "renderEntities", at = @At("HEAD"))
	private void swoopPerf$newFrame(Entity camera, CameraView view, float tickDelta, CallbackInfo ci) {
		ChunkTweaks.newFrame();
	}

	@Redirect(method = "renderEntities", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/world/ClientWorld;getChunk(Lnet/minecraft/util/math/BlockPos;)Lnet/minecraft/world/chunk/Chunk;"))
	private Chunk swoopPerf$column(ClientWorld w, BlockPos pos) {
		return ChunkTweaks.on() ? ChunkTweaks.column(w, pos) : w.getChunk(pos);
	}
}
