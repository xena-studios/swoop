package com.swoopclient.mc.tweaks.mixin;

import com.llamalad7.mixinextras.injector.ModifyExpressionValue;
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

	//? if <1.8 {
	/*@ModifyExpressionValue(method = "renderGui", at = @At(value = "FIELD",
	*///?} else if <1.8.2 {
	/*@ModifyExpressionValue(method = "method_9775", at = @At(value = "FIELD",
	*///?} else {
	@ModifyExpressionValue(method = "render", at = @At(value = "FIELD",
	//?}
			target = "Lnet/minecraft/client/option/GameOptions;sensitivity:F"))
	private float swoop$zoomSensitivity(float sensitivity) {
		return Tweaks.zoom == null ? sensitivity : Tweaks.zoomedSensitivity(sensitivity);
	}

	@ModifyExpressionValue(method = "updateLightmap", at = @At(value = "FIELD",
			target = "Lnet/minecraft/client/option/GameOptions;gamma:F"))
	private float swoop$fullbright(float gamma) {
		return Tweaks.fullbright == null ? gamma : Tweaks.fullbrightGamma(gamma);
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
