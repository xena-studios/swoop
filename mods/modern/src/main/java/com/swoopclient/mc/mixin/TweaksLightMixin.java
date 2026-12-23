package com.swoopclient.mc.mixin;

import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.tweaks.Tweaks;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Fullbright: while the lightmap is worked out, the Brightness option reads far past its
 * slider's 100% (and goes back right after), so the world lights up the way vanilla would.
 */
//? if >=26 {
@Mixin(net.minecraft.client.renderer.LightmapRenderStateExtractor.class)
//?} else {
/*@Mixin(net.minecraft.client.renderer.LightTexture.class)
*///?}
public abstract class TweaksLightMixin {
	@Unique
	private Object swoop$gamma;

	//? if >=26 {
	@Inject(method = "extract", at = @At("HEAD"))
	//?} else {
	/*@Inject(method = "updateLightTexture", at = @At("HEAD"))
	*///?}
	private void swoop$bright(CallbackInfo ci) {
		double g = Tweaks.fullbrightGamma();
		if (g >= 0) {
			//? if >=1.19 {
			OptionInstanceAccessor o = (OptionInstanceAccessor) (Object) Mc.client().options.gamma();
			swoop$gamma = o.swoop$value();
			o.swoop$setValue(g);
			//?} else {
			/*swoop$gamma = com.swoopclient.mc.platform.Opts.gamma();
			com.swoopclient.mc.platform.Opts.setGamma(g);
			*///?}
		}
	}

	//? if >=26 {
	@Inject(method = "extract", at = @At("RETURN"))
	//?} else {
	/*@Inject(method = "updateLightTexture", at = @At("RETURN"))
	*///?}
	private void swoop$restore(CallbackInfo ci) {
		if (swoop$gamma != null) {
			//? if >=1.19 {
			((OptionInstanceAccessor) (Object) Mc.client().options.gamma()).swoop$setValue(swoop$gamma);
			//?} else {
			/*com.swoopclient.mc.platform.Opts.setGamma((Double) swoop$gamma);
			*///?}
			swoop$gamma = null;
		}
	}
}
