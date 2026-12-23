// Forge variant: Forge's Mixin (0.7.11, or 0.8.5 on 1.12.2) has no MixinExtras, so the
// MixinExtras injectors of src/main are plain injectors here. Keep the two in step.
package com.swoopclient.mc.tweaks.mixin;

import net.minecraft.client.option.GameOptions;
import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.block.Block;
import net.minecraft.block.material.Material;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.Camera;
import net.minecraft.client.render.GameRenderer;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.effect.StatusEffect;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Zoom (field of view and mouse speed), fullbright, no fog and clear water. */
@Mixin(GameRenderer.class)
public abstract class TweaksGameRendererMixin {
	@Shadow
	private MinecraftClient client;

	@Inject(method = "getFov", at = @At("RETURN"), cancellable = true)
	private void swoop$zoom(float tickDelta, boolean changingFov, CallbackInfoReturnable<Float> cir) {
		if (changingFov && Tweaks.zoom != null) {
			double divisor = Tweaks.zoomDivisor();
			if (divisor > 1.0001) {
				cir.setReturnValue((float) (cir.getReturnValue() / divisor));
			}
		}
	}

	// Mouse speed and gamma are swapped in for the method and put back after it, instead of
	// @Redirects on the field reads: a @Redirect claims the read, and Skyblock mods (NEU)
	// redirect the same mouse-speed read. This way both apply.
	private static float swoop$sensitivity = Float.NaN;
	private static float swoop$gamma = Float.NaN;

	//? if <1.8 {
	/*@Inject(method = "renderGui", at = @At("HEAD"))
	*///?} else if <1.8.2 {
	/*@Inject(method = "method_9775", at = @At("HEAD"))
	*///?} else {
	@Inject(method = "render", at = @At("HEAD"))
	//?}
	private void swoop$zoomSensitivity(CallbackInfo ci) {
		GameOptions options = client.options;
		if (!Float.isNaN(swoop$sensitivity)) {
			options.sensitivity = swoop$sensitivity; // the last frame threw before RETURN
			swoop$sensitivity = Float.NaN;
		}
		if (Tweaks.zoom == null) {
			return;
		}
		float zoomed = Tweaks.zoomedSensitivity(options.sensitivity);
		if (zoomed != options.sensitivity) {
			swoop$sensitivity = options.sensitivity;
			options.sensitivity = zoomed;
		}
	}

	//? if <1.8 {
	/*@Inject(method = "renderGui", at = @At("RETURN"))
	*///?} else if <1.8.2 {
	/*@Inject(method = "method_9775", at = @At("RETURN"))
	*///?} else {
	@Inject(method = "render", at = @At("RETURN"))
	//?}
	private void swoop$zoomSensitivityEnd(CallbackInfo ci) {
		if (!Float.isNaN(swoop$sensitivity)) {
			client.options.sensitivity = swoop$sensitivity;
			swoop$sensitivity = Float.NaN;
		}
	}

	@Inject(method = "updateLightmap", at = @At("HEAD"))
	private void swoop$fullbright(CallbackInfo ci) {
		GameOptions options = client.options;
		if (!Float.isNaN(swoop$gamma)) {
			options.gamma = swoop$gamma;
			swoop$gamma = Float.NaN;
		}
		if (Tweaks.fullbright == null) {
			return;
		}
		float bright = Tweaks.fullbrightGamma(options.gamma);
		if (bright != options.gamma) {
			swoop$gamma = options.gamma;
			options.gamma = bright;
		}
	}

	@Inject(method = "updateLightmap", at = @At("RETURN"))
	private void swoop$fullbrightEnd(CallbackInfo ci) {
		if (!Float.isNaN(swoop$gamma)) {
			client.options.gamma = swoop$gamma;
			swoop$gamma = Float.NaN;
		}
	}

	@Inject(method = "renderFog", at = @At("TAIL"))
	private void swoop$fog(int i, float tickDelta, CallbackInfo ci) {
		if (Tweaks.noFog == null || client.world == null) {
			return;
		}
		boolean noFog = Tweaks.noFog.isActive();
		boolean clearWater = Tweaks.clearWater.isActive() && Tweaks.removeWaterFog.isOn();
		if (!noFog && !clearWater) {
			return;
		}
		Entity entity = com.swoopclient.mc.core.Mc.cameraEntity(client);
		//? if >=1.9 {
		/*if (entity instanceof LivingEntity && ((LivingEntity) entity).hasStatusEffect(net.minecraft.entity.effect.StatusEffects.BLINDNESS)) {
			return;
		}
		Material material = Camera.method_9371(client.world, entity, tickDelta).getMaterial();
		*///?} else if <1.8 {
		/*if (entity instanceof LivingEntity && ((LivingEntity) entity).hasStatusEffect(StatusEffect.BLINDNESS)) {
			return; // blindness is a game effect, not scenery
		}
		Material material = Camera.method_805(client.world, (LivingEntity) entity, tickDelta).getMaterial();
		*///?} else {
		if (entity instanceof LivingEntity && ((LivingEntity) entity).hasStatusEffect(StatusEffect.BLINDNESS)) {
			return; // blindness is a game effect, not scenery
		}
		Block block = Camera.getSubmergedBlock(client.world, entity, tickDelta);
		Material material = block.getMaterial();
		//?}
		if (material == Material.WATER) {
			if (clearWater) {
				GlStateManager.fogDensity(0.015F);
			}
		} else if (material != Material.LAVA && noFog) {
			// Linear fog that starts beyond anything rendered.
			//? if >=1.9 {
			/*GlStateManager.method_12285(GlStateManager.class_2867.LINEAR);
			*///?} else {
			GlStateManager.fogMode(9729);
			//?}
			GlStateManager.fogStart(1.0E6F);
			GlStateManager.fogEnd(1.0E6F + 1.0F);
		}
	}
}
