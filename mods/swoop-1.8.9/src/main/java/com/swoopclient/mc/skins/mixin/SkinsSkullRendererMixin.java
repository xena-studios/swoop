package com.swoopclient.mc.skins.mixin;

import com.mojang.authlib.GameProfile;
import com.swoopclient.mc.cosmetics.LocalSkin;
import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.render.block.entity.SkullBlockEntityRenderer;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.Direction;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArg;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Player heads (placed, worn on a head, held or in an inventory all draw through here): notes
 * which skin the head uses so {@link SkinsSkullModelMixin} can draw its hat layer in 3D.
 */
@Mixin(SkullBlockEntityRenderer.class)
public abstract class SkinsSkullRendererMixin {
	//? if >=1.9 {
	/*private static final String RENDER = "method_10108(FFFLnet/minecraft/util/math/Direction;FILcom/mojang/authlib/GameProfile;IF)V";
	*///?} else {
	private static final String RENDER = "render(FFFLnet/minecraft/util/math/Direction;FILcom/mojang/authlib/GameProfile;I)V";
	//?}

	@Unique
	private static boolean swoop$player;

	@Unique
	private static boolean swoop$cubes;

	@Inject(method = RENDER, at = @At("HEAD"))
	//? if >=1.9 {
	/*private void swoop$start(float x, float y, float z, Direction direction, float rotation, int type, GameProfile owner,
			int breakStage, float animation, CallbackInfo ci) {
	*///?} else {
	private void swoop$start(float x, float y, float z, Direction direction, float rotation, int type, GameProfile owner,
			int breakStage, CallbackInfo ci) {
	//?}
		Skins3D.skullSkin = null;
		// Type 3 is a player head; the break animation draws the head again with the crack texture.
		swoop$player = type == 3 && breakStage < 0;
		swoop$cubes = swoop$player && Skins3D.wantsSkull(x + 0.5, y, z + 0.5);
	}

	@ModifyArg(method = RENDER, at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/render/block/entity/SkullBlockEntityRenderer;bindTexture(Lnet/minecraft/util/Identifier;)V"))
	private Identifier swoop$skin(Identifier texture) {
		if (swoop$player) {
			if (LocalSkin.everyone != null) {
				texture = LocalSkin.everyone; // the skins test puts one skin on everyone
			}
			if (swoop$cubes) {
				Skins3D.skullSkin = texture;
			}
		}
		return texture;
	}

	@Inject(method = RENDER, at = @At("RETURN"))
	private void swoop$end(CallbackInfo ci) {
		Skins3D.skullSkin = null;
		swoop$player = false;
		swoop$cubes = false;
	}
}
