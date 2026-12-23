package com.swoopclient.mc.perf.render.mixin;

import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import com.swoopclient.mc.perf.render.Terrain189;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.render.chunk.ChunkBuilder;
import net.minecraft.client.world.BuiltChunk;
import net.minecraft.client.world.ChunkAssemblyHelper;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** perf.renderer: solid and cutout layers go into region buffers instead of a list or VBO per section. */
@Mixin(ChunkBuilder.class)
public abstract class ChunkUploadMixin {
	// 1.9+ passes the section's distance too (the upload queue is sorted by it).
	//? if >=1.9 {
	/*@Inject(method = "method_12419(Lnet/minecraft/client/render/RenderLayer;Lnet/minecraft/client/render/BufferBuilder;Lnet/minecraft/client/world/BuiltChunk;Lnet/minecraft/client/world/ChunkAssemblyHelper;D)Lcom/google/common/util/concurrent/ListenableFuture;",
			at = @At("HEAD"), cancellable = true)
	private void swoopRender$upload(RenderLayer layer, net.minecraft.client.render.BufferBuilder bb, BuiltChunk chunk, ChunkAssemblyHelper data, double distance,
			CallbackInfoReturnable<ListenableFuture<Object>> cir) {
	*///?} else {
	@Inject(method = "upload(Lnet/minecraft/client/render/RenderLayer;Lnet/minecraft/client/render/BufferBuilder;Lnet/minecraft/client/world/BuiltChunk;Lnet/minecraft/client/world/ChunkAssemblyHelper;)Lcom/google/common/util/concurrent/ListenableFuture;",
			at = @At("HEAD"), cancellable = true)
	private void swoopRender$upload(RenderLayer layer, net.minecraft.client.render.BufferBuilder bb, BuiltChunk chunk, ChunkAssemblyHelper data,
			CallbackInfoReturnable<ListenableFuture<Object>> cir) {
	//?}
		// Off the client thread vanilla queues this same call for the client thread: handle it there.
		if (Terrain189.handles(layer) && MinecraftClient.getInstance().isOnThread() && Terrain189.upload(chunk, layer, bb)) {
			bb.offset(0.0, 0.0, 0.0);
			cir.setReturnValue(Futures.<Object>immediateFuture(null));
		}
	}
}
