package com.swoopclient.mc.tweaks.mixin;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.item.HeldItemRenderer;
import net.minecraft.item.ItemStack;
import net.minecraft.util.UseAction;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Constant;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.ModifyConstant;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** 1.7 animations, held item size and position, low fire and the underwater overlay. */
@Mixin(HeldItemRenderer.class)
public abstract class TweaksHeldItemRendererMixin {
	@Shadow
	@Final
	private MinecraftClient client;

	@Shadow
	private ItemStack mainHand;

	@Unique
	private float swoop$swing;

	@Inject(method = "renderArmHoldingItem", at = @At("HEAD"))
	private void swoop$captureSwing(float tickDelta, CallbackInfo ci) {
		swoop$swing = client.player == null ? 0.0F : client.player.getHandSwingProgress(tickDelta);
	}

	/**
	 * 1.8 drops the swing while an item is in use; 1.7 kept it, which is what makes blockhitting,
	 * and swinging while eating or drawing a bow, visible.
	 */
	@ModifyArg(method = "renderArmHoldingItem", index = 1, at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/render/item/HeldItemRenderer;applyEquipAndSwingOffset(FF)V"))
	private float swoop$oldSwing(float swing) {
		if (Tweaks.oldAnimations == null || !Tweaks.oldAnimations.isActive() || mainHand == null
				|| client.player == null || com.swoopclient.mc.core.Mc.itemUseTicks(client.player) <= 0) {
			return swing;
		}
		UseAction action = mainHand.getUseAction();
		boolean block = action == UseAction.BLOCK && Tweaks.oldBlockhit.isOn();
		boolean other = (action == UseAction.EAT || action == UseAction.DRINK || action == UseAction.BOW)
				&& Tweaks.oldEatBow.isOn();
		return block || other ? swoop$swing : swing;
	}

	/**
	 * 1.7 held the fishing rod (and carrot on a stick) further right, lower and smaller. Both
	 * versions draw the same flat sprite after the same hand transform; this is the difference
	 * between them, worked out from 1.7.10's ItemRenderer (rotate 180 for these items, then the 2D
	 * item transform: translate 0 -0.3 0, scale 1.5, rotate 50 Y and 335 Z, translate -0.9375
	 * -0.0625 0) and 1.8.9's (fishing_rod.json "firstperson": rotation 0 45 25, translation 0 4 2,
	 * scale 1.7, inside the item renderer's scale 2, 0.5 and centring). It comes out as an exact
	 * move, a 5 degree turn and a 15/17 scale, so the rod lands where 1.7.10 drew it, swing and
	 * equip animations included.
	 */
	//? if <1.8.2 {
	/*@Inject(method = "renderArmHoldingItem", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/item/HeldItemRenderer;"
			+ "method_9872(Lnet/minecraft/entity/LivingEntity;Lnet/minecraft/item/ItemStack;Lnet/minecraft/class_2464;)V"))
	*///?} else {
	@Inject(method = "renderArmHoldingItem", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/item/HeldItemRenderer;"
			+ "renderItem(Lnet/minecraft/entity/LivingEntity;Lnet/minecraft/item/ItemStack;Lnet/minecraft/client/render/model/json/ModelTransformation$Mode;)V"))
	//?}
	private void swoop$oldRod(float tickDelta, CallbackInfo ci) {
		if (Tweaks.oldRod(mainHand)) {
			GlStateManager.translate(0.22072F, 0.13093F, -0.43278F);
			GlStateManager.rotate(5.0F, 0.0F, 1.0F, 0.0F);
			GlStateManager.scale(15.0F / 17.0F, 15.0F / 17.0F, 15.0F / 17.0F);
		}
	}

	/** Position first, in camera space (right, up, away), before the hand's own transform. */
	@Inject(method = "applyEquipAndSwingOffset", at = @At("HEAD"))
	private void swoop$itemPosition(float equipProgress, float swingProgress, CallbackInfo ci) {
		if (Tweaks.itemModel != null && Tweaks.itemModel.isActive()) {
			// ±100 moves about half a block.
			GlStateManager.translate(Tweaks.itemX.getFloat() / 200.0F, Tweaks.itemY.getFloat() / 200.0F,
					-Tweaks.itemZ.getFloat() / 200.0F);
		}
	}

	/** Size last, in the item's own frame, so it shrinks or grows where it sits. */
	@Inject(method = "applyEquipAndSwingOffset", at = @At("TAIL"))
	private void swoop$itemScale(float equipProgress, float swingProgress, CallbackInfo ci) {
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
