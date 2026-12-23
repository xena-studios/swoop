package com.swoopclient.mc.perf.render.mixin;

import com.swoopclient.mc.perf.render.RegionRenderer;
import com.swoopclient.mc.perf.render.Terrain189;
import net.minecraft.client.render.CameraView;
import net.minecraft.client.render.WorldRenderer;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** perf.renderer lifecycle: per-frame upkeep, and dropping every region when the renderer resets. */
@Mixin(WorldRenderer.class)
public abstract class WorldRendererRegionMixin {
	@Inject(method = "setupTerrain", at = @At("HEAD"))
	private void swoopRender$frame(Entity entity, double tickDelta, CameraView view, int frame, boolean spectator, CallbackInfo ci) {
		Terrain189.frame();
	}

	@Inject(method = "reload()V", at = @At("HEAD"))
	private void swoopRender$reload(CallbackInfo ci) {
		RegionRenderer.destroyAll();
	}

	@Inject(method = "setWorld", at = @At("HEAD"))
	private void swoopRender$world(ClientWorld world, CallbackInfo ci) {
		RegionRenderer.destroyAll();
	}
}
