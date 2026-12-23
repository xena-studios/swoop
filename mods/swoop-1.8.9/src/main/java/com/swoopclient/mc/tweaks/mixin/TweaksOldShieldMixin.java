package com.swoopclient.mc.tweaks.mixin;

//? if >=1.9 {
/*import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.gui.screen.options.HandOption;
import net.minecraft.client.render.entity.feature.HeldItemRenderer;
import net.minecraft.client.render.model.json.ModelTransformation;
import net.minecraft.entity.LivingEntity;
import net.minecraft.item.ItemStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// 1.7 blockhitting in third person, 1.9 and later: while the sword shows the block
// (TweaksOldThirdPersonMixin), the off-hand shield isn't drawn. Listed only in the 1.9+ configs.
@Mixin(HeldItemRenderer.class)
public abstract class TweaksOldShieldMixin {
	@Inject(method = "method_12484", at = @At("HEAD"), cancellable = true)
	private void swoop$hideShield(LivingEntity entity, ItemStack stack, ModelTransformation.Mode mode, HandOption arm, CallbackInfo ci) {
		if (Tweaks.oldAnimationsOn() && stack == entity.getOffHandStack() && Tweaks.swordBlocking(entity)) {
			ci.cancel();
		}
	}
}
*///?} else {
// 1.9 and later only; not listed on 1.8.
public final class TweaksOldShieldMixin {
	private TweaksOldShieldMixin() {
	}
}
//?}
