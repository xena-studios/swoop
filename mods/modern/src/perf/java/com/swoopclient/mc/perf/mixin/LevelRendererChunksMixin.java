package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.ChunkTweaks;
import net.minecraft.client.renderer.LevelRenderer;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//? if >=1.15 {
import net.minecraft.client.multiplayer.ClientLevel;
//?} else {
/*import net.minecraft.client.multiplayer.MultiPlayerLevel;
*///?}

import java.util.Set;

/** perf.chunks (see {@link ChunkTweaks}): the camera section's open faces, once per tick and camera block. */
@Mixin(LevelRenderer.class)
public abstract class LevelRendererChunksMixin {
	//? if >=1.15 {
	@Shadow
	private ClientLevel level;
	//?} else {
	/*@Shadow
	private MultiPlayerLevel level;
	*///?}

	@Inject(method = "getVisibleDirections", at = @At("HEAD"), cancellable = true)
	private void swoopPerf$cachedFaces(BlockPos pos, CallbackInfoReturnable<Set<Direction>> cir) {
		if (ChunkTweaks.on()) {
			Set<Direction> cached = ChunkTweaks.cachedFaces(level, pos);
			if (cached != null) {
				cir.setReturnValue(cached);
			}
		}
	}

	@Inject(method = "getVisibleDirections", at = @At("RETURN"))
	private void swoopPerf$storeFaces(BlockPos pos, CallbackInfoReturnable<Set<Direction>> cir) {
		if (ChunkTweaks.on()) {
			ChunkTweaks.storeFaces(level, pos, cir.getReturnValue());
		}
	}
}
