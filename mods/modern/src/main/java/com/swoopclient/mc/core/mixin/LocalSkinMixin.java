package com.swoopclient.mc.core.mixin;

import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.cosmetics.Cosmetics;
import com.swoopclient.mc.cosmetics.LocalSkin;
import net.minecraft.client.player.AbstractClientPlayer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * The offline skin from the Wardrobe ({@link LocalSkin}, your own player) and the Swoop cape ({@link Cosmetics},
 * yours and other Swoop players'). Everything that draws a player (the world, the inventory, your arm)
 * and picks its model asks these; the game's own cape layer draws the Swoop cape, so it keeps
 * vanilla's model, physics and "Cape" skin-part toggle. One hook for both: a second injector on
 * the same return would never run once the first had set the value.
 */
@Mixin(AbstractClientPlayer.class)
public abstract class LocalSkinMixin {
	//? if >=1.20.2 {
	@Inject(method = "getSkin", at = @At("RETURN"), cancellable = true)
	//? if >=1.21.9 {
	private void swoop$localSkin(CallbackInfoReturnable<net.minecraft.world.entity.player.PlayerSkin> cir) {
	//?} else {
	/*private void swoop$localSkin(CallbackInfoReturnable<net.minecraft.client.resources.PlayerSkin> cir) {
	*///?}
		// The offline skin is your own; the Swoop cape is yours or, from the lookup, another player's.
		String texture = LocalSkin.active() && LocalSkin.isLocalPlayer(this) ? LocalSkin.texture() : null;
		String cape = Cosmetics.capeFor(this);
		if (texture == null && cape == null) {
			return;
		}
		//? if >=1.21.9 {
		net.minecraft.world.entity.player.PlayerSkin skin = cir.getReturnValue();
		net.minecraft.core.ClientAsset.Texture body = skin.body();
		net.minecraft.world.entity.player.PlayerModelType model = skin.model();
		net.minecraft.core.ClientAsset.Texture capeTexture = skin.cape();
		if (texture != null) {
			body = asset(texture);
			model = LocalSkin.slim() ? net.minecraft.world.entity.player.PlayerModelType.SLIM : net.minecraft.world.entity.player.PlayerModelType.WIDE;
		}
		if (cape != null) {
			capeTexture = asset(cape);
		}
		cir.setReturnValue(new net.minecraft.world.entity.player.PlayerSkin(body, capeTexture, skin.elytra(), model, skin.secure()));
		//?} else if >=1.21 {
		/*net.minecraft.client.resources.PlayerSkin skin = cir.getReturnValue();
		cir.setReturnValue(new net.minecraft.client.resources.PlayerSkin(
				texture != null ? net.minecraft.resources.ResourceLocation.parse(texture) : skin.texture(),
				texture != null ? null : skin.textureUrl(),
				cape != null ? net.minecraft.resources.ResourceLocation.parse(cape) : skin.capeTexture(),
				skin.elytraTexture(),
				texture == null ? skin.model() : LocalSkin.slim() ? net.minecraft.client.resources.PlayerSkin.Model.SLIM : net.minecraft.client.resources.PlayerSkin.Model.WIDE,
				skin.secure()));
		*///?} else {
		/*net.minecraft.client.resources.PlayerSkin skin = cir.getReturnValue();
		cir.setReturnValue(new net.minecraft.client.resources.PlayerSkin(
				texture != null ? new net.minecraft.resources.ResourceLocation(texture) : skin.texture(),
				texture != null ? null : skin.textureUrl(),
				cape != null ? new net.minecraft.resources.ResourceLocation(cape) : skin.capeTexture(),
				skin.elytraTexture(),
				texture == null ? skin.model() : LocalSkin.slim() ? net.minecraft.client.resources.PlayerSkin.Model.SLIM : net.minecraft.client.resources.PlayerSkin.Model.WIDE,
				skin.secure()));
		*///?}
	}

	//? if >=1.21.9 {
	private static net.minecraft.core.ClientAsset.Texture asset(String texture) {
		//? if >=1.21.11 {
		net.minecraft.resources.Identifier id = net.minecraft.resources.Identifier.parse(texture);
		//?} else {
		/*net.minecraft.resources.ResourceLocation id = net.minecraft.resources.ResourceLocation.parse(texture);
		*///?}
		return new net.minecraft.core.ClientAsset.ResourceTexture(id, id);
	}
	//?}
	//?} else {
	/*@Inject(method = "getSkinTextureLocation", at = @At("HEAD"), cancellable = true)
	private void swoop$localSkin(CallbackInfoReturnable<net.minecraft.resources.ResourceLocation> cir) {
		if (LocalSkin.active() && LocalSkin.isLocalPlayer(this)) {
			String texture = LocalSkin.texture();
			if (texture != null) {
				cir.setReturnValue(new net.minecraft.resources.ResourceLocation(texture));
			}
		}
	}

	@Inject(method = "getModelName", at = @At("HEAD"), cancellable = true)
	private void swoop$localModel(CallbackInfoReturnable<String> cir) {
		if (LocalSkin.active() && LocalSkin.isLocalPlayer(this) && LocalSkin.texture() != null) {
			cir.setReturnValue(LocalSkin.slim() ? "slim" : "default");
		}
	}

	@Inject(method = "getCloakTextureLocation", at = @At("HEAD"), cancellable = true)
	private void swoop$swoopCape(CallbackInfoReturnable<net.minecraft.resources.ResourceLocation> cir) {
		String cape = Cosmetics.capeFor(this);
		if (cape != null) {
			cir.setReturnValue(new net.minecraft.resources.ResourceLocation(cape));
		}
	}
	*///?}
}
