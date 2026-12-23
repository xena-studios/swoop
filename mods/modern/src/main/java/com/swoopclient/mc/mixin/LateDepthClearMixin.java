package com.swoopclient.mc.mixin;

import org.spongepowered.asm.mixin.Mixin;
//? if >=26.4 {
import com.swoopclient.mc.tweaks.LateDepthClear;
import com.mojang.renderpearl.api.commands.CommandEncoder;
import com.mojang.renderpearl.api.commands.RenderPassDescriptor;
import com.mojang.renderpearl.api.textures.GpuTexture;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Clears the screen's depth only once something uses it (see LateDepthClear). */
@Mixin(com.mojang.renderpearl.frontend.FrontendCommandEncoder.class)
public abstract class LateDepthClearMixin {
	@Inject(method = "clearDepthTexture", at = @At("HEAD"), cancellable = true)
	private void swoop$postpone(GpuTexture depth, double value, CallbackInfo ci) {
		if (LateDepthClear.postpone(depth, value)) {
			ci.cancel();
		}
	}

	@ModifyVariable(method = "createRenderPass", at = @At("HEAD"), argsOnly = true)
	private RenderPassDescriptor swoop$begin(RenderPassDescriptor pass) {
		return LateDepthClear.begin((CommandEncoder) this, pass);
	}

	@Inject(method = {"clearColorAndDepthTextures", "clearStencilTexture", "writeToTexture", "copyBufferToTexture", "copyTextureToTexture",
			"copyTextureToBuffer(Lcom/mojang/renderpearl/api/textures/GpuTexture;Lcom/mojang/renderpearl/api/buffers/GpuBuffer;JI)V",
			"copyTextureToBuffer(Lcom/mojang/renderpearl/api/textures/GpuTexture;Lcom/mojang/renderpearl/api/buffers/GpuBuffer;JIIIII)V"},
			at = @At("HEAD"))
	private void swoop$settle(CallbackInfo ci) {
		LateDepthClear.settle((CommandEncoder) this);
	}
}
//?} else {
/*/^* Only 26.4 and up has this command encoder. ^/
@Mixin(net.minecraft.client.renderer.GameRenderer.class)
public abstract class LateDepthClearMixin {
}
*///?}
