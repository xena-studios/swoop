package com.swoopclient.mc.cosmetics.mixin;

import com.swoopclient.mc.cosmetics.Cosmetics;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * The Swoop cape ({@link Cosmetics}) in place of a vanilla or OptiFine cape, on your own player.
 * Vanilla's cape layer still draws it, so its model, physics and the "Cape" skin-part toggle stay.
 */
@Mixin(AbstractClientPlayerEntity.class)
public abstract class CosmeticsCapeMixin {
	// Yarn 1.8.9 build 604 has the names swapped: getSkinId() is the cape (see LocalSkinMixin).
	@Inject(method = "getSkinId()Lnet/minecraft/util/Identifier;", at = @At("HEAD"), cancellable = true)
	private void swoop$swoopCape(CallbackInfoReturnable<Identifier> cir) {
		Identifier cape = Cosmetics.capeFor(this);
		if (cape != null) {
			cir.setReturnValue(cape);
		}
	}

	//? if <1.8 {
	/*// 1.7.10 checks the cape field itself before drawing one.
	@Inject(method = "canRenderCapeTexture", at = @At("HEAD"), cancellable = true)
	private void swoop$hasSwoopCape(CallbackInfoReturnable<Boolean> cir) {
		if (Cosmetics.capeFor(this) != null) {
			cir.setReturnValue(true);
		}
	}
	*///?}
}
