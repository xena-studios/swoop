package com.swoopclient.mc.cosmetics.mixin;

import com.swoopclient.mc.cosmetics.LocalSkin;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Offline skin from the Wardrobe, on your own player only. */
@Mixin(AbstractClientPlayerEntity.class)
public abstract class LocalSkinMixin {
	// Yarn 1.8.9 build 604 has these two swapped: getCapeId() is the skin texture (it falls back
	// to DefaultSkinHelper) and getSkinId() is the cape.
	@Inject(method = "getCapeId()Lnet/minecraft/util/Identifier;", at = @At("HEAD"), cancellable = true)
	private void swoop$skin(CallbackInfoReturnable<Identifier> cir) {
		if (LocalSkin.everyone != null) {
			cir.setReturnValue(LocalSkin.everyone);
		} else if ((Object) this == MinecraftClient.getInstance().player && LocalSkin.active()) {
			Identifier id = LocalSkin.id();
			if (id != null) {
				cir.setReturnValue(id);
			}
		}
	}

	//? if >=1.8 {
	// 1.7.10 has no slim model.
	@Inject(method = "getModel", at = @At("HEAD"), cancellable = true)
	private void swoop$model(CallbackInfoReturnable<String> cir) {
		if (LocalSkin.everyone != null) {
			cir.setReturnValue(LocalSkin.everyoneSlim ? "slim" : "default");
		} else if ((Object) this == MinecraftClient.getInstance().player && LocalSkin.active()) {
			cir.setReturnValue(LocalSkin.slim() ? "slim" : "default");
		}
	}
	//?}
}
