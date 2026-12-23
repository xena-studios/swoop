package com.swoopclient.mc.perf.render.mixin;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.mc.perf.render.Terrain189;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.render.world.ListedChunkRenderManager;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** perf.renderer: draws solid and cutout layers by region (translucent stays vanilla). */
@Mixin(ListedChunkRenderManager.class)
public abstract class ListedChunkRenderManagerMixin {
	@Inject(method = "render", at = @At("HEAD"), cancellable = true)
	private void swoopRender$render(RenderLayer layer, CallbackInfo ci) {
		if (!Terrain189.handles(layer)) {
			return;
		}
		ChunkRenderManagerAccessor self = (ChunkRenderManagerAccessor) (Object) this;
		ci.cancel();
		if (!self.swoopRender$ready()) {
			return;
		}
		Terrain189.render(self.swoopRender$visible(), layer, self.swoopRender$viewX(), self.swoopRender$viewY(),
				self.swoopRender$viewZ());
		GlStateManager.clearColor();
		self.swoopRender$visible().clear();
	}
}
