package com.swoopclient.mc.cosmetics.mixin;

import com.swoopclient.mc.cosmetics.Emoting;
import net.minecraft.client.render.entity.model.BiPedModel;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Emotes: moves a player's head, arms and legs after the game has posed them. On the two-legged
 * model, so worn armour moves too; the player model copies the sleeves and trousers after this.
 */
@Mixin(BiPedModel.class)
public abstract class EmotePoseMixin {
	@Inject(method = "setAngles(FFFFFFLnet/minecraft/entity/Entity;)V", at = @At("TAIL"))
	private void swoop$emote(float a, float b, float c, float d, float e, float scale, Entity entity, CallbackInfo ci) {
		Emoting.pose((BiPedModel) (Object) this, entity);
	}
}
