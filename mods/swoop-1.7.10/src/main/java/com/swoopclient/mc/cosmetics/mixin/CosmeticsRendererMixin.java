package com.swoopclient.mc.cosmetics.mixin;

import com.swoopclient.mc.cosmetics.WingsFeatureRenderer;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * 1.7.10's version of the 1.8.9 mixin (same file in mods/swoop-1.8.9). 1.7.10 has no feature
 * layers: the wings are drawn after the player's own extras (armour on the head, ears, cape), in
 * the same model space.
 */
@Mixin(PlayerEntityRenderer.class)
public abstract class CosmeticsRendererMixin {
	@Unique
	private WingsFeatureRenderer swoop$wings;

	@Inject(method = "method_1582(Lnet/minecraft/client/network/AbstractClientPlayerEntity;F)V", at = @At("TAIL"))
	private void swoop$wings(AbstractClientPlayerEntity player, float tickDelta, CallbackInfo ci) {
		if (!(this instanceof CosmeticsFeaturesAccessor)) {
			return; // another mod kept the accessor out
		}
		if (swoop$wings == null) {
			swoop$wings = new WingsFeatureRenderer((PlayerEntityRenderer) (Object) this);
		}
		float age = player.ticksAlive + tickDelta;
		swoop$wings.render(player, 0.0F, 0.0F, tickDelta, age, 0.0F, 0.0F, 0.0625F);
	}
}
