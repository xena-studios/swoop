package com.swoopclient.bench.mixin;

import com.swoopclient.bench.ModernBench;
import com.mojang.renderpearl.api.commands.RenderPass;
import com.mojang.renderpearl.api.commands.RenderPassDescriptor;
import com.mojang.renderpearl.api.textures.GpuTexture;
import com.mojang.renderpearl.frontend.FrontendCommandEncoder;
import org.joml.Vector4fc;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** SWOOP_BENCH_PASSES: logs what one measured frame asks of the GPU, pass by pass. Also SWOOP_BENCH_AB experiments on it. */
@Mixin(FrontendCommandEncoder.class)
public abstract class BenchPassesMixin {
	@Inject(method = "createRenderPass", at = @At("HEAD"))
	private void swoopBench$pass(RenderPassDescriptor d, CallbackInfoReturnable<RenderPass> cir) {
		if (ModernBench.tracing()) {
			StringBuilder s = new StringBuilder("pass " + d.label().get() + " area " + d.renderArea());
			for (RenderPassDescriptor.Attachment a : d.attachments()) {
				GpuTexture t = a.textureView().texture();
				s.append("\n      ").append(t.getLabel()).append(' ').append(t.getFormat()).append(' ')
						.append(a.textureView().getWidth(0)).append('x').append(a.textureView().getHeight(0))
						.append(a.clearValue() != null ? " clear" : a.load() ? " load" : " discard").append(a.store() ? " store" : " drop");
			}
			ModernBench.trace(s.toString());
		}
	}

	@Inject(method = "clearColorTexture", at = @At("HEAD"), cancellable = true)
	private void swoopBench$clear(GpuTexture t, Vector4fc c, CallbackInfo ci) {
		if (ModernBench.tracing()) {
			ModernBench.trace("CLEAR colour " + t.getLabel());
		}
		if (ModernBench.trying("clearoutline") && t.getLabel().startsWith("FBO")) {
			ci.cancel();
		}
	}

	@Inject(method = "clearColorAndDepthTextures", at = @At("HEAD"))
	private void swoopBench$clearBoth(GpuTexture t, Vector4fc c, GpuTexture depth, double v, CallbackInfo ci) {
		if (ModernBench.tracing()) {
			ModernBench.trace("CLEAR colour+depth " + t.getLabel() + ", " + depth.getLabel());
		}
	}

	@Inject(method = "clearDepthTexture", at = @At("HEAD"), cancellable = true)
	private void swoopBench$clearDepth(GpuTexture t, double v, CallbackInfo ci) {
		if (ModernBench.tracing()) {
			ModernBench.trace("CLEAR depth " + t.getLabel());
		}
		if (ModernBench.trying("cleardepth") && t.getLabel().startsWith("Main")) {
			ci.cancel(); // right only in spectator mode: no hand is drawn after it
		}
	}

	@Inject(method = "copyTextureToTexture", at = @At("HEAD"))
	private void swoopBench$copy(GpuTexture from, GpuTexture to, int mip, int a, int b, int c, int d, int w, int h, CallbackInfo ci) {
		if (ModernBench.tracing()) {
			ModernBench.trace("COPY " + from.getLabel() + " -> " + to.getLabel() + " " + w + "x" + h);
		}
	}

	@Inject(method = "submit", at = @At("HEAD"))
	private void swoopBench$submit(CallbackInfo ci) {
		if (ModernBench.tracing()) {
			ModernBench.trace("SUBMIT");
		}
	}
}
