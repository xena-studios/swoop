package com.swoopclient.mc.core.mixin;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Swoop wings: adds {@link com.swoopclient.mc.cosmetics.WingsLayer} to the player renderers (wide
 * and slim). Listed on the nodes that draw cosmetics (every node: {@code cosmeticsNodesLeftOut} in
 * swoop.gradle.kts).
 */
//? if >=1.21.9 {
@Mixin(net.minecraft.client.renderer.entity.player.AvatarRenderer.class)
//?} else {
/*@Mixin(net.minecraft.client.renderer.entity.player.PlayerRenderer.class)
*///?}
public abstract class CosmeticsLayerMixin {
	//? if >=1.21.9 {
	@Inject(method = "<init>", at = @At("TAIL"))
	private void swoop$wings(CallbackInfo ci) {
		if (this instanceof LivingEntityRendererInvoker) { // not where another mod kept the invoker out
			((LivingEntityRendererInvoker) this).swoop$addLayer(new com.swoopclient.mc.cosmetics.WingsLayer(
					(net.minecraft.client.renderer.entity.player.AvatarRenderer<?>) (Object) this));
		}
	}
	//?} else if >=1.17 {
	/*@Inject(method = "<init>", at = @At("TAIL"))
	private void swoop$wings(CallbackInfo ci) {
		if (this instanceof LivingEntityRendererInvoker) { // not where another mod kept the invoker out
			((LivingEntityRendererInvoker) this).swoop$addLayer(new com.swoopclient.mc.cosmetics.WingsLayer(
					(net.minecraft.client.renderer.entity.player.PlayerRenderer) (Object) this));
		}
	}
	*///?} else {
	/*// Before 1.17 the one-argument constructor calls the two-argument one: only that one adds the layer.
	@Inject(method = "<init>(Lnet/minecraft/client/renderer/entity/EntityRenderDispatcher;Z)V", at = @At("TAIL"))
	private void swoop$wings(CallbackInfo ci) {
		if (this instanceof LivingEntityRendererInvoker) { // not where another mod kept the invoker out
			((LivingEntityRendererInvoker) this).swoop$addLayer(new com.swoopclient.mc.cosmetics.WingsLayer(
					(net.minecraft.client.renderer.entity.player.PlayerRenderer) (Object) this));
		}
	}
	*///?}
}
