package com.swoopclient.mc.tweaks.mixin;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.render.item.HeldItemRenderer;
import net.minecraft.client.gui.screen.options.HandOption;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyConstant;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 1.11.2's version of the 1.8.9 mixin (same file in mods/swoop-1.8.9): held item size and
 * position, low fire and the underwater overlay. No 1.7 animations: 1.12 has no sword blocking,
 * and the module isn't registered here.
 */
@Mixin(HeldItemRenderer.class)
public abstract class TweaksHeldItemRendererMixin {
	/** Position first (the equip offset, a translate), in camera space. */
	@Inject(method = "method_12335", at = @At("HEAD"))
	private void swoop$itemPosition(HandOption hand, float equipProgress, CallbackInfo ci) {
		if (Tweaks.itemModel != null && Tweaks.itemModel.isActive()) {
			float side = hand == HandOption.RIGHT ? 1 : -1;
			GlStateManager.translate(side * Tweaks.itemX.getFloat() / 200.0F, Tweaks.itemY.getFloat() / 200.0F,
					-Tweaks.itemZ.getFloat() / 200.0F);
		}
	}

	/** Size last (after the swing rotation), in the item's own frame. */
	@Inject(method = "method_12332", at = @At("TAIL"))
	private void swoop$itemScale(HandOption hand, float swingProgress, CallbackInfo ci) {
		if (Tweaks.itemModel != null && Tweaks.itemModel.isActive()) {
			float s = Tweaks.itemScale.getFloat() / 100.0F;
			GlStateManager.scale(s, s, s);
		}
	}

	@Inject(method = "renderFireOverlay", at = @At("HEAD"))
	private void swoop$lowFireStart(float tickDelta, CallbackInfo ci) {
		GlStateManager.pushMatrix();
		if (Tweaks.lowFire != null && Tweaks.lowFire.isActive()) {
			GlStateManager.translate(0.0F, -Tweaks.fireHeight.getFloat() / 100.0F, 0.0F);
		}
	}

	@Inject(method = "renderFireOverlay", at = @At("RETURN"))
	private void swoop$lowFireEnd(float tickDelta, CallbackInfo ci) {
		GlStateManager.popMatrix();
	}

	@ModifyConstant(method = "renderFireOverlay", constant = @Constant(floatValue = 0.9F))
	private float swoop$fireOpacity(float alpha) {
		return Tweaks.lowFire != null && Tweaks.lowFire.isActive() ? Tweaks.fireOpacity.getFloat() / 100.0F : alpha;
	}

	@Inject(method = "renderUnderwaterOverlay", at = @At("HEAD"), cancellable = true)
	private void swoop$clearWater(float tickDelta, CallbackInfo ci) {
		if (Tweaks.clearWater != null && Tweaks.clearWater.isActive() && Tweaks.removeOverlay.isOn()) {
			ci.cancel();
		}
	}
}
