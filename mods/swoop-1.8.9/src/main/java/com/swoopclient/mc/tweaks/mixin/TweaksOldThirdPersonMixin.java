package com.swoopclient.mc.tweaks.mixin;

//? if >=1.9 {
/*import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.gui.screen.options.HandOption;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.client.render.entity.model.BiPedModel;
import net.minecraft.client.render.entity.model.PlayerEntityModel;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// 1.7 blockhitting in third person, 1.9 and later: a player blocking with an off-hand shield and a
// sword in the main hand holds the sword arm up to block, as on 1.8, and the shield arm hangs
// (TweaksOldShieldMixin leaves the shield out). Listed only in the 1.9+ tweaks configs.
@Mixin(PlayerEntityRenderer.class)
public abstract class TweaksOldThirdPersonMixin {
	@Inject(method = "setModelPose", at = @At("TAIL"))
	private void swoop$swordBlockPose(AbstractClientPlayerEntity player, CallbackInfo ci) {
		if (!Tweaks.oldAnimationsOn() || !Tweaks.swordBlocking(player)) {
			return;
		}
		PlayerEntityModel model = ((PlayerEntityRenderer) (Object) this).getModel();
		if (player.getDurability() == HandOption.RIGHT) {
			model.field_13385 = BiPedModel.class_2850.BLOCK;
			model.field_13384 = BiPedModel.class_2850.EMPTY;
		} else {
			model.field_13384 = BiPedModel.class_2850.BLOCK;
			model.field_13385 = BiPedModel.class_2850.EMPTY;
		}
	}
}
*///?} else {
// 1.9 and later only; not listed on 1.8.
public final class TweaksOldThirdPersonMixin {
	private TweaksOldThirdPersonMixin() {
	}
}
//?}
