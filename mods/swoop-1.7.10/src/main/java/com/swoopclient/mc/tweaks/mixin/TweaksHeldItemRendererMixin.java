package com.swoopclient.mc.tweaks.mixin;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.render.item.HeldItemRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyConstant;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 1.7.10's version of the 1.8.9 mixin (same file in mods/swoop-1.8.9): held item size and
 * position, low fire and the underwater overlay. 1.7.10 already animates the 1.7 way, so there's
 * no 1.7 animations part. Its held item is placed by plain GL calls inside one method: the
 * position goes before the hand's translate and the size after its scale.
 */
@Mixin(HeldItemRenderer.class)
public abstract class TweaksHeldItemRendererMixin {
	/** Position first, in camera space (right, up, away), before the hand's own transform. */
	@Inject(method = "renderArmHoldingItem", at = @At(value = "INVOKE", target = "Lorg/lwjgl/opengl/GL11;glTranslatef(FFF)V", ordinal = 6))
	private void swoop$itemPosition(float tickDelta, CallbackInfo ci) {
		if (Tweaks.itemModel != null && Tweaks.itemModel.isActive()) {
			// ±100 moves about half a block.
			GlStateManager.translate(Tweaks.itemX.getFloat() / 200.0F, Tweaks.itemY.getFloat() / 200.0F,
					-Tweaks.itemZ.getFloat() / 200.0F);
		}
	}

	/** Size last, in the item's own frame, so it shrinks or grows where it sits. */
	@Inject(method = "renderArmHoldingItem", at = @At(value = "INVOKE", target = "Lorg/lwjgl/opengl/GL11;glScalef(FFF)V", ordinal = 3, shift = At.Shift.AFTER))
	private void swoop$itemScale(float tickDelta, CallbackInfo ci) {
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
