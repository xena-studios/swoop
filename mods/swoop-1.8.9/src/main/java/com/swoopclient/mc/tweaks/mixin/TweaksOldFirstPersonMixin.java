package com.swoopclient.mc.tweaks.mixin;

//? if >=1.9 {
/*import com.swoopclient.mc.core.Mc;
import com.swoopclient.mc.tweaks.Tweaks;
import com.mojang.blaze3d.platform.GlStateManager;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.options.HandOption;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.item.HeldItemRenderer;
import net.minecraft.client.render.item.ItemRenderer;
import net.minecraft.client.render.model.BakedModel;
import net.minecraft.client.texture.SpriteAtlasTexture;
import net.minecraft.client.texture.TextureManager;
import net.minecraft.item.ItemStack;
import net.minecraft.util.Hand;
import net.minecraft.util.UseAction;
import net.minecraft.util.math.MathHelper;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// 1.7 animations in first person, 1.9 and later (listed only in the 1.9+ tweaks configs; 1.8 has
// its own hooks in TweaksHeldItemRendererMixin).
//  - Blockhitting: 1.9 took sword blocking away; servers (and ViaVersion on 1.8 servers) block
//    with a shield in the off hand instead. While that shield is raised and a sword is in the main
//    hand, the sword is drawn in 1.8's blocking pose, with the swing kept (1.7), and the shield
//    isn't drawn.
//  - The fishing rod held the 1.7 way, as on 1.8.
//  - Swinging while eating, drinking or drawing a bow.
// The 1.8 poses are drawn exactly: 1.8's hand transform and 1.8's item model transform, then the
// item's model without this version's first-person transform (Forge applies those its own way).
@Mixin(HeldItemRenderer.class)
public abstract class TweaksOldFirstPersonMixin {
	@Shadow
	@Final
	private MinecraftClient client;

	@Inject(method = "method_12329", at = @At("HEAD"), cancellable = true)
	private void swoop$oldPose(AbstractClientPlayerEntity player, float tickDelta, float pitch, Hand hand, float swing,
			ItemStack stack, float equip, CallbackInfo ci) {
		if (!Tweaks.oldAnimationsOn()) {
			return;
		}
		boolean blocking = Tweaks.swordBlocking(player);
		if (hand == Hand.OFF_HAND) {
			if (blocking) {
				ci.cancel(); // the shield does the blocking; the sword shows it
			}
			return;
		}
		boolean rod = !blocking && !Mc.empty(stack) && Tweaks.oldRod(stack);
		if (!blocking && !rod) {
			return;
		}
		int side = player.getDurability() == HandOption.RIGHT ? 1 : -1;
		GlStateManager.pushMatrix();
		if (rod) {
			swoop$swingOffset(side, swing);
		}
		swoop$equipAndSwing(side, equip, swing);
		if (blocking) {
			GlStateManager.translate(side * -0.5F, 0.2F, 0.0F);
			GlStateManager.rotate(side * 30.0F, 0.0F, 1.0F, 0.0F);
			GlStateManager.rotate(-80.0F, 1.0F, 0.0F, 0.0F);
			GlStateManager.rotate(side * 60.0F, 0.0F, 1.0F, 0.0F);
			// 1.8's sword model, first person: rotation 0 -135 25, translation 0 4 2, scale 1.7.
			swoop$model18(side, -135.0F, 25.0F);
		} else {
			// The 1.7 rod, as on 1.8 (TweaksHeldItemRendererMixin), then 1.8's rod model: 0 45 25.
			GlStateManager.translate(side * 0.22072F, 0.13093F, -0.43278F);
			GlStateManager.rotate(side * 5.0F, 0.0F, 1.0F, 0.0F);
			GlStateManager.scale(15.0F / 17.0F, 15.0F / 17.0F, 15.0F / 17.0F);
			swoop$model18(side, 45.0F, 25.0F);
		}
		swoop$draw(player, stack);
		GlStateManager.popMatrix();
		ci.cancel();
	}

	// The item's own model, drawn without this version's first-person transform (the 1.8 one is
	// already applied), with the state ItemRenderer#method_12459 sets up.
	private void swoop$draw(AbstractClientPlayerEntity player, ItemStack stack) {
		ItemRenderer items = client.getItemRenderer();
		BakedModel model = items.method_12457(stack, player.world, player);
		TextureManager textures = client.getTextureManager();
		textures.bindTexture(SpriteAtlasTexture.BLOCK_ATLAS_TEX);
		textures.getTexture(SpriteAtlasTexture.BLOCK_ATLAS_TEX).pushFilter(false, false);
		GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
		GlStateManager.enableRescaleNormal();
		GlStateManager.alphaFunc(516, 0.1F);
		GlStateManager.enableBlend();
		GlStateManager.blendFuncSeparate(770, 771, 1, 0);
		items.renderItem(stack, model);
		GlStateManager.disableRescaleNormal();
		GlStateManager.disableBlend();
		textures.bindTexture(SpriteAtlasTexture.BLOCK_ATLAS_TEX);
		textures.getTexture(SpriteAtlasTexture.BLOCK_ATLAS_TEX).pop();
	}

	// Eating, drinking and drawing a bow: 1.7 kept the swing (1.8 and later drop it).
	@Inject(method = "method_12329", at = @At(value = "INVOKE", shift = At.Shift.AFTER,
			target = "Lnet/minecraft/client/render/item/HeldItemRenderer;method_12335(Lnet/minecraft/client/gui/screen/options/HandOption;F)V"))
	private void swoop$useSwing(AbstractClientPlayerEntity player, float tickDelta, float pitch, Hand hand, float swing,
			ItemStack stack, float equip, CallbackInfo ci) {
		if (!Tweaks.oldAnimationsOn() || !Tweaks.oldEatBow.isOn() || swing <= 0.0F || Mc.empty(stack)
				|| !player.method_13061() || player.method_13065() <= 0 || player.method_13062() != hand) {
			return;
		}
		UseAction action = stack.getUseAction();
		if (action != UseAction.EAT && action != UseAction.DRINK && action != UseAction.BOW) {
			return;
		}
		HandOption arm = hand == Hand.MAIN_HAND ? player.getDurability() : player.getDurability().method_13037();
		int side = arm == HandOption.RIGHT ? 1 : -1;
		// This version's swing rotation (HeldItemRenderer#method_12332).
		float g = MathHelper.sin(swing * swing * (float) Math.PI);
		GlStateManager.rotate(side * (45.0F + g * -20.0F), 0.0F, 1.0F, 0.0F);
		float h = MathHelper.sin(MathHelper.sqrt(swing) * (float) Math.PI);
		GlStateManager.rotate(side * h * -20.0F, 0.0F, 0.0F, 1.0F);
		GlStateManager.rotate(h * -80.0F, 1.0F, 0.0F, 0.0F);
		GlStateManager.rotate(side * -45.0F, 0.0F, 1.0F, 0.0F);
	}

	// 1.8's swing movement (HeldItemRenderer#translateSwingProgress on 1.8), mirrored for the left hand.
	private static void swoop$swingOffset(int side, float swing) {
		float f = -0.4F * MathHelper.sin(MathHelper.sqrt(swing) * (float) Math.PI);
		float g = 0.2F * MathHelper.sin(MathHelper.sqrt(swing) * (float) Math.PI * 2.0F);
		float h = -0.2F * MathHelper.sin(swing * (float) Math.PI);
		GlStateManager.translate(side * f, g, h);
	}

	// 1.8's hand transform (HeldItemRenderer#applyEquipAndSwingOffset on 1.8), mirrored for the left hand.
	private static void swoop$equipAndSwing(int side, float equip, float swing) {
		GlStateManager.translate(side * 0.56F, -0.52F, -0.71999997F);
		GlStateManager.translate(0.0F, equip * -0.6F, 0.0F);
		GlStateManager.rotate(side * 45.0F, 0.0F, 1.0F, 0.0F);
		float f = MathHelper.sin(swing * swing * (float) Math.PI);
		float g = MathHelper.sin(MathHelper.sqrt(swing) * (float) Math.PI);
		GlStateManager.rotate(side * f * -20.0F, 0.0F, 1.0F, 0.0F);
		GlStateManager.rotate(side * g * -20.0F, 0.0F, 0.0F, 1.0F);
		GlStateManager.rotate(g * -80.0F, 1.0F, 0.0F, 0.0F);
		GlStateManager.scale(0.4F, 0.4F, 0.4F);
	}

	// A 1.8 first-person item model transform (translation 0 4 2, scale 1.7, rotation 0 y z),
	// applied in 1.8's order (translate, Y, X, Z, scale).
	private static void swoop$model18(int side, float y, float z) {
		GlStateManager.translate(0.0F, 4.0F / 16.0F, 2.0F / 16.0F);
		GlStateManager.rotate(side * y, 0.0F, 1.0F, 0.0F);
		GlStateManager.rotate(side * z, 0.0F, 0.0F, 1.0F);
		GlStateManager.scale(1.7F, 1.7F, 1.7F);
	}
}
*///?} else {
// 1.9 and later only (1.8 has its own hooks in TweaksHeldItemRendererMixin); not listed on 1.8.
public final class TweaksOldFirstPersonMixin {
	private TweaksOldFirstPersonMixin() {
	}
}
//?}
