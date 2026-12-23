package com.swoopclient.mc.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Zoom: the world's field of view divided by the zoom (not the hand's). */
//? if >=26 {
@Mixin(net.minecraft.client.Camera.class)
//?} else {
/*@Mixin(net.minecraft.client.renderer.GameRenderer.class)
*///?}
public abstract class TweaksFovMixin {
	//? if >=26 {
	@Inject(method = "calculateFov", at = @At("RETURN"), cancellable = true)
	private void swoop$zoom(float partialTicks, CallbackInfoReturnable<Float> cir) {
		if (Tweaks.isZooming()) {
			cir.setReturnValue((float) (cir.getReturnValue() / Tweaks.zoomDivisor()));
		}
	}
	//?} else {
	/*@Inject(method = "getFov", at = @At("RETURN"), cancellable = true)
	//? if >=1.21.2 {
	private void swoop$zoom(net.minecraft.client.Camera camera, float partialTicks, boolean useFovSetting, CallbackInfoReturnable<Float> cir) {
		if (useFovSetting && Tweaks.isZooming()) {
			cir.setReturnValue((float) (cir.getReturnValue() / Tweaks.zoomDivisor()));
		}
	}
	//?} else if >=1.14 {
	/^private void swoop$zoom(net.minecraft.client.Camera camera, float partialTicks, boolean useFovSetting, CallbackInfoReturnable<Double> cir) {
		if (useFovSetting && Tweaks.isZooming()) {
			cir.setReturnValue(cir.getReturnValue() / Tweaks.zoomDivisor());
		}
	}
	^///?} else {
	/^private void swoop$zoom(float partialTicks, boolean useFovSetting, CallbackInfoReturnable<Double> cir) {
		if (useFovSetting && Tweaks.isZooming()) {
			cir.setReturnValue(cir.getReturnValue() / Tweaks.zoomDivisor());
		}
	}
	^///?}
	*///?}
}
