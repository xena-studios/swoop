package com.swoopclient.mc.mixin;

//? if >=1.15 {
import com.mojang.blaze3d.vertex.PoseStack;
//?}
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Held Item: the first-person item's size and position (an empty hand is left alone). */
//? if >=26.3 {
@Mixin(net.minecraft.client.renderer.FirstPersonHandsAndItemsRenderer.class)
//?} else {
/*@Mixin(net.minecraft.client.renderer.ItemInHandRenderer.class)
*///?}
public abstract class TweaksHandMixin {
	@Unique
	private int swoop$pushed;

	//? if >=26.3 {
	@Inject(method = "submitArmWithItem", at = @At("HEAD"))
	private void swoop$item(net.minecraft.client.renderer.state.level.PlayerRenderState player,
			net.minecraft.client.renderer.state.level.FirstPersonHandsAndItemsRenderState state, float partialTicks, float xRot,
			InteractionHand hand, float attack, ItemStack stack, float inverseArmHeight, PoseStack pose,
			net.minecraft.client.renderer.SubmitNodeCollector collector, int light, CallbackInfo ci) {
		swoop$begin(stack, pose);
	}

	@Inject(method = "submitArmWithItem", at = @At("RETURN"))
	private void swoop$itemDone(net.minecraft.client.renderer.state.level.PlayerRenderState player,
			net.minecraft.client.renderer.state.level.FirstPersonHandsAndItemsRenderState state, float partialTicks, float xRot,
			InteractionHand hand, float attack, ItemStack stack, float inverseArmHeight, PoseStack pose,
			net.minecraft.client.renderer.SubmitNodeCollector collector, int light, CallbackInfo ci) {
		swoop$end(pose);
	}
	//?} else if >=1.21.9 {
	/*//? if >=26.2 {
	private static final String ARM = "submitArmWithItem";
	//?} else {
	/^private static final String ARM = "renderArmWithItem";
	^///?}

	@Inject(method = ARM, at = @At("HEAD"))
	private void swoop$item(net.minecraft.client.player.AbstractClientPlayer player, float partialTicks, float xRot, InteractionHand hand,
			float attack, ItemStack stack, float inverseArmHeight, PoseStack pose, net.minecraft.client.renderer.SubmitNodeCollector collector, int light, CallbackInfo ci) {
		swoop$begin(stack, pose);
	}

	@Inject(method = ARM, at = @At("RETURN"))
	private void swoop$itemDone(net.minecraft.client.player.AbstractClientPlayer player, float partialTicks, float xRot, InteractionHand hand,
			float attack, ItemStack stack, float inverseArmHeight, PoseStack pose, net.minecraft.client.renderer.SubmitNodeCollector collector, int light, CallbackInfo ci) {
		swoop$end(pose);
	}
	*///?} else if <1.15 {
	/*@Inject(method = "renderArmWithItem", at = @At("HEAD"))
	private void swoop$item(net.minecraft.client.player.AbstractClientPlayer player, float partialTicks, float xRot, InteractionHand hand,
			float swing, ItemStack stack, float equip, CallbackInfo ci) {
		if (!Tweaks.itemModel.isActive() || stack.isEmpty()) {
			return;
		}
		com.mojang.blaze3d.platform.GlStateManager.pushMatrix();
		swoop$pushed++;
		com.mojang.blaze3d.platform.GlStateManager.translated(Tweaks.itemX.get() * 0.004, Tweaks.itemY.get() * 0.004, -Tweaks.itemZ.get() * 0.004);
		float s = (float) (Tweaks.itemScale.get() / 100.0);
		com.mojang.blaze3d.platform.GlStateManager.scalef(s, s, s);
	}

	@Inject(method = "renderArmWithItem", at = @At("RETURN"))
	private void swoop$itemDone(net.minecraft.client.player.AbstractClientPlayer player, float partialTicks, float xRot, InteractionHand hand,
			float swing, ItemStack stack, float equip, CallbackInfo ci) {
		if (swoop$pushed > 0) {
			swoop$pushed--;
			com.mojang.blaze3d.platform.GlStateManager.popMatrix();
		}
	}
	*///?} else {
	/*@Inject(method = "renderArmWithItem", at = @At("HEAD"))
	private void swoop$item(net.minecraft.client.player.AbstractClientPlayer player, float partialTicks, float xRot, InteractionHand hand,
			float swing, ItemStack stack, float equip, PoseStack pose, net.minecraft.client.renderer.MultiBufferSource buffers, int light, CallbackInfo ci) {
		swoop$begin(stack, pose);
	}

	@Inject(method = "renderArmWithItem", at = @At("RETURN"))
	private void swoop$itemDone(net.minecraft.client.player.AbstractClientPlayer player, float partialTicks, float xRot, InteractionHand hand,
			float swing, ItemStack stack, float equip, PoseStack pose, net.minecraft.client.renderer.MultiBufferSource buffers, int light, CallbackInfo ci) {
		swoop$end(pose);
	}
	*///?}

	//? if >=1.15 {
	@Unique
	private void swoop$begin(ItemStack stack, PoseStack pose) {
		if (!Tweaks.itemModel.isActive() || stack.isEmpty()) {
			return;
		}
		pose.pushPose();
		swoop$pushed++;
		pose.translate(Tweaks.itemX.get() * 0.004, Tweaks.itemY.get() * 0.004, -Tweaks.itemZ.get() * 0.004);
		float s = (float) (Tweaks.itemScale.get() / 100.0);
		pose.scale(s, s, s);
	}

	@Unique
	private void swoop$end(PoseStack pose) {
		if (swoop$pushed > 0) {
			swoop$pushed--;
			pose.popPose();
		}
	}
	//?}
}
