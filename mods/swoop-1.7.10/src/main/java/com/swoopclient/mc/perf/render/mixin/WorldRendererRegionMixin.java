package com.swoopclient.mc.perf.render.mixin;

import com.swoopclient.mc.perf.render.RegionRenderer;
import com.swoopclient.mc.perf.render.Terrain1710;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.WorldRenderer;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.entity.LivingEntity;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

import java.util.List;

/**
 * perf.renderer on 1.7.10 (Terrain1710): the per-frame switch, throwing regions away when the
 * renderer reloads or the world changes, and drawing the solid pass's visible sections from the
 * region buffers in place of 1.7.10's display lists (the translucent pass keeps them).
 */
@Mixin(WorldRenderer.class)
public abstract class WorldRendererRegionMixin {
	@Shadow
	@Final
	private MinecraftClient client;

	@Shadow
	private List visibleChunks;

	/** Start of each pass's terrain drawing; the solid pass comes first every frame. */
	@Inject(method = "method_1374", at = @At("HEAD"))
	private void swoopRender$frame(LivingEntity camera, int pass, double tickDelta, CallbackInfoReturnable<Integer> cir) {
		if (pass == 0) {
			Terrain1710.frame();
		}
	}

	@Inject(method = "reload", at = @At("HEAD"))
	private void swoopRender$reload(CallbackInfo ci) {
		RegionRenderer.destroyAll();
	}

	@Inject(method = "setWorld", at = @At("HEAD"))
	private void swoopRender$world(ClientWorld world, CallbackInfo ci) {
		RegionRenderer.destroyAll();
	}

	/** The visible sections are collected; draw the solid pass from the regions instead of the lists. */
	@Redirect(method = "method_1368", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/WorldRenderer;method_1366(ID)V"))
	private void swoopRender$draw(WorldRenderer self, int pass, double tickDelta) {
		if (pass != 0 || !RegionRenderer.handles(0)) {
			self.method_1366(pass, tickDelta);
			return;
		}
		LivingEntity cam = client.field_6279;
		double x = cam.prevTickX + (cam.x - cam.prevTickX) * tickDelta;
		double y = cam.prevTickY + (cam.y - cam.prevTickY) * tickDelta;
		double z = cam.prevTickZ + (cam.z - cam.prevTickZ) * tickDelta;
		client.gameRenderer.beforeWorldRender(tickDelta);
		Terrain1710.render(visibleChunks, x, y, z);
		client.gameRenderer.afterWorldRender(tickDelta);
	}
}
