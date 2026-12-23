package com.swoopclient.mc.mixin;

import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import org.spongepowered.asm.mixin.Mixin;
//? if <1.15 {
/*import com.swoopclient.mc.tweaks.HitColour;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.ModifyArg;
*///?}

/**
 * Hit Colour on 1.14, which tints hurt mobs with GL state instead of an overlay texture: the
 * four values vanilla puts in its tint buffer for the hurt colour (red, green, blue, mix) come
 * from {@code HitColour}. Listed only before 1.15 (mixinBefore in swoop.gradle.kts).
 */
@Mixin(LivingEntityRenderer.class)
public abstract class HitColourGlMixin {
	//? if <1.15 {
	/*private static final String PUT = "Ljava/nio/FloatBuffer;put(F)Ljava/nio/FloatBuffer;";
	private static final String SETUP = "setupOverlayColor(Lnet/minecraft/world/entity/LivingEntity;FZ)Z";

	@ModifyArg(method = SETUP, at = @At(value = "INVOKE", target = PUT, ordinal = 0))
	private float swoop$red(float v) {
		return HitColour.glChannel(0, v);
	}

	@ModifyArg(method = SETUP, at = @At(value = "INVOKE", target = PUT, ordinal = 1))
	private float swoop$green(float v) {
		return HitColour.glChannel(1, v);
	}

	@ModifyArg(method = SETUP, at = @At(value = "INVOKE", target = PUT, ordinal = 2))
	private float swoop$blue(float v) {
		return HitColour.glChannel(2, v);
	}

	@ModifyArg(method = SETUP, at = @At(value = "INVOKE", target = PUT, ordinal = 3))
	private float swoop$mix(float v) {
		return HitColour.glChannel(3, v);
	}
	*///?}
}
