package com.swoopclient.mc.tweaks.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.render.entity.feature.ArmorFeatureRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** 1.7 animations: armour takes the hurt tint too, as it did before 1.8. */
@Mixin(ArmorFeatureRenderer.class)
public abstract class TweaksArmorFeatureRendererMixin {
	@Inject(method = "combineTextures", at = @At("HEAD"), cancellable = true)
	private void swoop$armorTint(CallbackInfoReturnable<Boolean> cir) {
		if (Tweaks.oldAnimations != null && Tweaks.oldAnimations.isActive() && Tweaks.oldArmorTint.isOn()) {
			cir.setReturnValue(true);
		}
	}
}
