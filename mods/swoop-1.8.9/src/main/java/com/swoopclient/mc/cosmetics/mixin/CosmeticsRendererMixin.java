package com.swoopclient.mc.cosmetics.mixin;

import com.swoopclient.mc.cosmetics.WingsFeatureRenderer;
import net.minecraft.client.render.entity.EntityRenderDispatcher;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Adds the wings layer ({@link WingsFeatureRenderer}) to both player renderers (wide and slim). */
@Mixin(PlayerEntityRenderer.class)
public abstract class CosmeticsRendererMixin {
	@SuppressWarnings("unchecked")
	@Inject(method = "<init>(Lnet/minecraft/client/render/entity/EntityRenderDispatcher;Z)V", at = @At("RETURN"))
	private void swoop$wings(EntityRenderDispatcher dispatcher, boolean slim, CallbackInfo ci) {
		if (this instanceof CosmeticsFeaturesAccessor) { // not where another mod kept the accessor out
			((CosmeticsFeaturesAccessor) this).swoop$features().add(new WingsFeatureRenderer((PlayerEntityRenderer) (Object) this));
		}
	}
}
