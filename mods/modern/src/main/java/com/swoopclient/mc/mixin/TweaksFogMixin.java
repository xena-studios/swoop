package com.swoopclient.mc.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
//? if >=1.14 {
import net.minecraft.client.Camera;
//?}
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
//? if >=1.17 {
import net.minecraft.world.level.material.FogType;
//?} else {
/*import net.minecraft.tags.FluidTags;
import net.minecraft.world.level.material.FluidState;
*///?}
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
//? if >=1.21.6 {
import net.minecraft.client.renderer.fog.FogRenderer;
//?} else if >=1.21.2 {
/*import net.minecraft.client.renderer.FogParameters;
import net.minecraft.client.renderer.FogRenderer;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
*///?} else if <1.15 {
/*import com.mojang.blaze3d.platform.GlStateManager;
import net.minecraft.client.renderer.FogRenderer;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
*///?} else if <1.17 {
/*import com.mojang.blaze3d.platform.GlStateManager;
import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.client.renderer.FogRenderer;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
*///?} else {
/*import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.client.renderer.FogRenderer;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
*///?}
//? if >=26 {
import net.minecraft.client.renderer.fog.FogData;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//?} else if >=1.21.6 {
/*import org.spongepowered.asm.mixin.injection.ModifyArg;
*///?}

/**
 * No Fog (no distance fog in the open air) and Clear Water's thinner underwater fog. Blindness,
 * darkness, lava and powder snow keep fogging the view.
 */
@Mixin(FogRenderer.class)
public abstract class TweaksFogMixin {
	//? if >=26 {
	@Shadow
	private FogType getFogType(Camera camera) {
		throw new AssertionError();
	}

	@Inject(method = "setupFog", at = @At("RETURN"))
	private void swoop$fog(Camera camera, int renderDistanceInChunks, net.minecraft.client.DeltaTracker delta, float darken,
			//? if >=26.4 {
			net.minecraft.client.multiplayer.ClientLevel level, boolean bossFog, CallbackInfoReturnable<FogData> cir) {
			//?} else {
			/*net.minecraft.client.multiplayer.ClientLevel level, CallbackInfoReturnable<FogData> cir) {
			*///?}
		FogData fog = cir.getReturnValue();
		FogType type = getFogType(camera);
		// 26.x reports open air as ATMOSPHERIC (getFogType maps the camera's NONE to it).
		if ((type == FogType.ATMOSPHERIC || type == FogType.NONE) && Tweaks.noFog.isActive() && !effectFog(camera.entity())) {
			fog.environmentalStart = Float.MAX_VALUE / 2;
			fog.environmentalEnd = Float.MAX_VALUE;
			fog.renderDistanceStart = Float.MAX_VALUE / 2;
			fog.renderDistanceEnd = Float.MAX_VALUE;
		} else if (type == FogType.WATER && Tweaks.clearWater.isActive() && Tweaks.removeWaterFog.isOn() && !effectFog(camera.entity())) {
			fog.environmentalStart = -8;
			fog.environmentalEnd = Math.max(fog.environmentalEnd * 3, renderDistanceInChunks * 16 * 0.7f);
			fog.skyEnd = fog.environmentalEnd;
			fog.cloudEnd = fog.environmentalEnd;
		}
	}
	//?} else if >=1.21.6 {
	/*// 1.21.x writes the fog data to the GPU before setupFog returns: change the values it writes.
	private static final String UPDATE = "Lnet/minecraft/client/renderer/fog/FogRenderer;updateBuffer(Ljava/nio/ByteBuffer;ILorg/joml/Vector4f;FFFFFF)V";

	/^* 1 for No Fog, 2 for Clear Water's water fog, else 0 (the camera setupFog is called with). ^/
	private static int swoop$mode() {
		Camera camera = com.swoopclient.mc.platform.Mc.camera();
		FogType type = camera.getFluidInCamera();
		if ((type == FogType.ATMOSPHERIC || type == FogType.NONE) && Tweaks.noFog.isActive() && !effectFog(com.swoopclient.mc.platform.Mc.client().getCameraEntity())) {
			return 1;
		}
		if (type == FogType.WATER && Tweaks.clearWater.isActive() && Tweaks.removeWaterFog.isOn() && !effectFog(com.swoopclient.mc.platform.Mc.client().getCameraEntity())) {
			return 2;
		}
		return 0;
	}

	private static float swoop$waterEnd(float environmentalEnd, float renderDistanceEnd) {
		return Math.max(environmentalEnd * 3, renderDistanceEnd * 0.7f);
	}

	@ModifyArg(method = "setupFog", at = @At(value = "INVOKE", target = UPDATE), index = 3)
	private float swoop$environmentalStart(java.nio.ByteBuffer buf, int at, org.joml.Vector4f colour,
			float environmentalStart, float environmentalEnd, float renderDistanceStart, float renderDistanceEnd, float skyEnd, float cloudEnd) {
		int mode = swoop$mode();
		return mode == 1 ? Float.MAX_VALUE / 2 : mode == 2 ? -8 : environmentalStart;
	}

	@ModifyArg(method = "setupFog", at = @At(value = "INVOKE", target = UPDATE), index = 4)
	private float swoop$environmentalEnd(java.nio.ByteBuffer buf, int at, org.joml.Vector4f colour,
			float environmentalStart, float environmentalEnd, float renderDistanceStart, float renderDistanceEnd, float skyEnd, float cloudEnd) {
		int mode = swoop$mode();
		return mode == 1 ? Float.MAX_VALUE : mode == 2 ? swoop$waterEnd(environmentalEnd, renderDistanceEnd) : environmentalEnd;
	}

	@ModifyArg(method = "setupFog", at = @At(value = "INVOKE", target = UPDATE), index = 5)
	private float swoop$renderDistanceStart(java.nio.ByteBuffer buf, int at, org.joml.Vector4f colour,
			float environmentalStart, float environmentalEnd, float renderDistanceStart, float renderDistanceEnd, float skyEnd, float cloudEnd) {
		return swoop$mode() == 1 ? Float.MAX_VALUE / 2 : renderDistanceStart;
	}

	@ModifyArg(method = "setupFog", at = @At(value = "INVOKE", target = UPDATE), index = 6)
	private float swoop$renderDistanceEnd(java.nio.ByteBuffer buf, int at, org.joml.Vector4f colour,
			float environmentalStart, float environmentalEnd, float renderDistanceStart, float renderDistanceEnd, float skyEnd, float cloudEnd) {
		return swoop$mode() == 1 ? Float.MAX_VALUE : renderDistanceEnd;
	}

	@ModifyArg(method = "setupFog", at = @At(value = "INVOKE", target = UPDATE), index = 7)
	private float swoop$skyEnd(java.nio.ByteBuffer buf, int at, org.joml.Vector4f colour,
			float environmentalStart, float environmentalEnd, float renderDistanceStart, float renderDistanceEnd, float skyEnd, float cloudEnd) {
		return swoop$mode() == 2 ? swoop$waterEnd(environmentalEnd, renderDistanceEnd) : skyEnd;
	}

	@ModifyArg(method = "setupFog", at = @At(value = "INVOKE", target = UPDATE), index = 8)
	private float swoop$cloudEnd(java.nio.ByteBuffer buf, int at, org.joml.Vector4f colour,
			float environmentalStart, float environmentalEnd, float renderDistanceStart, float renderDistanceEnd, float skyEnd, float cloudEnd) {
		return swoop$mode() == 2 ? swoop$waterEnd(environmentalEnd, renderDistanceEnd) : cloudEnd;
	}
	*///?} else if >=1.21.2 {
	/*@Inject(method = "setupFog", at = @At("RETURN"), cancellable = true)
	private static void swoop$fog(Camera camera, FogRenderer.FogMode mode, org.joml.Vector4f colour, float distance, boolean thick,
			float partialTicks, CallbackInfoReturnable<FogParameters> cir) {
		FogParameters fog = cir.getReturnValue();
		if (fog == FogParameters.NO_FOG) {
			return;
		}
		FogType type = camera.getFluidInCamera();
		if (type == FogType.NONE && Tweaks.noFog.isActive() && !effectFog(camera.getEntity())) {
			cir.setReturnValue(new FogParameters(Float.MAX_VALUE / 2, Float.MAX_VALUE, fog.shape(), fog.red(), fog.green(), fog.blue(), fog.alpha()));
		} else if (type == FogType.WATER && Tweaks.clearWater.isActive() && Tweaks.removeWaterFog.isOn() && !effectFog(camera.getEntity())) {
			cir.setReturnValue(new FogParameters(-8, Math.max(fog.end() * 3, distance * 0.7f), fog.shape(), fog.red(), fog.green(), fog.blue(), fog.alpha()));
		}
	}
	*///?} else if <1.14 {
	/*// 1.13: no camera object; the fluid at the camera entity's eyes. Water fog is exponential
	// there (its mode can't be set from outside), so Clear Water thins it instead.
	@Inject(method = "setupFog", at = @At("TAIL"))
	private void swoop$fog(int mode, float partialTicks, CallbackInfo ci) {
		net.minecraft.client.Minecraft mc = net.minecraft.client.Minecraft.getInstance();
		Entity e = mc.getCameraEntity();
		if (e == null || mc.level == null) {
			return;
		}
		net.minecraft.world.level.material.FluidState fluid = net.minecraft.client.render.Camera.method_18136(mc.level, e, partialTicks);
		if (fluid.isEmpty() && Tweaks.noFog.isActive() && !effectFog(e)) {
			GlStateManager.fogStart(Float.MAX_VALUE / 2);
			GlStateManager.fogEnd(Float.MAX_VALUE);
		} else if (fluid.is(net.minecraft.tags.FluidTags.WATER) && Tweaks.clearWater.isActive() && Tweaks.removeWaterFog.isOn() && !effectFog(e)) {
			GlStateManager.fogDensity(0.005f);
		}
	}
	*///?} else if <1.15 {
	/*@Inject(method = "setupFog", at = @At("TAIL"))
	private void swoop$fog(Camera camera, int mode, CallbackInfo ci) {
		net.minecraft.world.level.material.FluidState fluid = camera.getFluidInCamera();
		float distance = com.swoopclient.mc.platform.Opts.renderDistance() * 16;
		if (fluid.isEmpty() && Tweaks.noFog.isActive() && !effectFog(camera.getEntity())) {
			GlStateManager.fogStart(Float.MAX_VALUE / 2);
			GlStateManager.fogEnd(Float.MAX_VALUE);
		} else if (fluid.is(net.minecraft.tags.FluidTags.WATER) && Tweaks.clearWater.isActive() && Tweaks.removeWaterFog.isOn() && !effectFog(camera.getEntity())) {
			GlStateManager.fogMode(GlStateManager.FogMode.LINEAR);
			GlStateManager.fogStart(-8);
			GlStateManager.fogEnd(distance * 0.7f);
		}
	}
	*///?} else if <1.17 {
	/*// Before 1.17 fog is GL's: linear in the open air, exponential under water.
	@Inject(method = "setupFog", at = @At("TAIL"))
	private static void swoop$fog(Camera camera, FogRenderer.FogMode mode, float distance, boolean thick, CallbackInfo ci) {
		FluidState fluid = camera.getFluidInCamera();
		if (fluid.isEmpty() && Tweaks.noFog.isActive() && !effectFog(camera.getEntity())) {
			RenderSystem.fogStart(Float.MAX_VALUE / 2);
			RenderSystem.fogEnd(Float.MAX_VALUE);
		} else if (fluid.is(FluidTags.WATER) && Tweaks.clearWater.isActive() && Tweaks.removeWaterFog.isOn() && !effectFog(camera.getEntity())) {
			RenderSystem.fogMode(GlStateManager.FogMode.LINEAR);
			RenderSystem.fogStart(-8);
			RenderSystem.fogEnd(distance * 0.7f);
		}
	}
	*///?} else if <1.19 {
	/*// Forge 1.17 and 1.18 add an overload with the frame's partial tick (vanilla's from 1.19) that does the work; Forge named it, so no remap.
	//? if forge && >=1.17 {
	/^@Inject(method = "setupFog(Lnet/minecraft/client/Camera;Lnet/minecraft/client/renderer/FogRenderer$FogMode;FZF)V", at = @At("TAIL"), remap = false)
	private static void swoop$fog(Camera camera, FogRenderer.FogMode mode, float distance, boolean thick, float partialTicks, CallbackInfo ci) {
	^///?} else {
	@Inject(method = "setupFog", at = @At("TAIL"))
	private static void swoop$fog(Camera camera, FogRenderer.FogMode mode, float distance, boolean thick, CallbackInfo ci) {
	//?}
		FogType type = camera.getFluidInCamera();
		if (type == FogType.NONE && Tweaks.noFog.isActive() && !effectFog(camera.getEntity())) {
			RenderSystem.setShaderFogStart(Float.MAX_VALUE / 2);
			RenderSystem.setShaderFogEnd(Float.MAX_VALUE);
		} else if (type == FogType.WATER && Tweaks.clearWater.isActive() && Tweaks.removeWaterFog.isOn() && !effectFog(camera.getEntity())) {
			RenderSystem.setShaderFogStart(-8);
			RenderSystem.setShaderFogEnd(Math.max(RenderSystem.getShaderFogEnd() * 3, distance * 0.7f));
		}
	}
	*///?} else {
	/*@Inject(method = "setupFog", at = @At("TAIL"))
	private static void swoop$fog(Camera camera, FogRenderer.FogMode mode, float distance, boolean thick, float partialTicks, CallbackInfo ci) {
		FogType type = camera.getFluidInCamera();
		if (type == FogType.NONE && Tweaks.noFog.isActive() && !effectFog(camera.getEntity())) {
			RenderSystem.setShaderFogStart(Float.MAX_VALUE / 2);
			RenderSystem.setShaderFogEnd(Float.MAX_VALUE);
		} else if (type == FogType.WATER && Tweaks.clearWater.isActive() && Tweaks.removeWaterFog.isOn() && !effectFog(camera.getEntity())) {
			RenderSystem.setShaderFogStart(-8);
			RenderSystem.setShaderFogEnd(Math.max(RenderSystem.getShaderFogEnd() * 3, distance * 0.7f));
		}
	}
	*///?}

	private static boolean effectFog(Entity e) {
		//? if >=1.19 {
		return e instanceof LivingEntity && (((LivingEntity) e).hasEffect(MobEffects.BLINDNESS) || ((LivingEntity) e).hasEffect(MobEffects.DARKNESS));
		//?} else {
		/*return e instanceof LivingEntity && ((LivingEntity) e).hasEffect(MobEffects.BLINDNESS);
		*///?}
	}
}
