package com.swoopclient.mc.tweaks.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.render.entity.LivingEntityRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArg;

/** Hit colour: the four components of the red hurt tint (1, 0, 0, 0.3 in vanilla). */
@Mixin(LivingEntityRenderer.class)
public abstract class TweaksLivingEntityRendererMixin {
	private static final String PUT = "Ljava/nio/FloatBuffer;put(F)Ljava/nio/FloatBuffer;";

	private static boolean swoop$on() {
		return Tweaks.hitColor != null && Tweaks.hitColor.isActive();
	}

	@ModifyArg(method = "method_10252", at = @At(value = "INVOKE", target = PUT, ordinal = 0))
	private float swoop$red(float v) {
		return swoop$on() ? (Tweaks.hitColorValue.argb() >> 16 & 0xFF) / 255.0F : v;
	}

	@ModifyArg(method = "method_10252", at = @At(value = "INVOKE", target = PUT, ordinal = 1))
	private float swoop$green(float v) {
		return swoop$on() ? (Tweaks.hitColorValue.argb() >> 8 & 0xFF) / 255.0F : v;
	}

	@ModifyArg(method = "method_10252", at = @At(value = "INVOKE", target = PUT, ordinal = 2))
	private float swoop$blue(float v) {
		return swoop$on() ? (Tweaks.hitColorValue.argb() & 0xFF) / 255.0F : v;
	}

	@ModifyArg(method = "method_10252", at = @At(value = "INVOKE", target = PUT, ordinal = 3))
	private float swoop$alpha(float v) {
		return swoop$on() ? (Tweaks.hitColorValue.argb() >>> 24) / 255.0F : v;
	}
}
