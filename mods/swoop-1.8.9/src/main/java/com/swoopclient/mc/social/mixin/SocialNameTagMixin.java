package com.swoopclient.mc.social.mixin;

import com.swoopclient.mc.social.Badges;
import net.minecraft.client.render.entity.LivingEntityRenderer;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.player.PlayerEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * The name tag above a living entity (the sneaking one is drawn inline here, the other through
 * the label method): for a badged player, its text gets the Swoop badge while it's drawn
 * ({@link Badges}). A scoreboard line drawn with the name has other text, so it gets none.
 */
@Mixin(LivingEntityRenderer.class)
public abstract class SocialNameTagMixin {
	//? if <1.8 {
	/*@Inject(method = "method_5782", at = @At("HEAD"))
	*///?} else if <1.9 {
	@Inject(method = "method_10256", at = @At("HEAD"))
	//?} else {
	/*@Inject(method = "method_12462", at = @At("HEAD"))
	*///?}
	private void swoop$badgeStart(LivingEntity entity, double x, double y, double z, CallbackInfo ci) {
		if (entity instanceof PlayerEntity) {
			Badges.nameTagStart(entity, entity.getName().asFormattedString());
		}
	}

	//? if <1.8 {
	/*@Inject(method = "method_5782", at = @At("RETURN"))
	*///?} else if <1.9 {
	@Inject(method = "method_10256", at = @At("RETURN"))
	//?} else {
	/*@Inject(method = "method_12462", at = @At("RETURN"))
	*///?}
	private void swoop$badgeEnd(LivingEntity entity, double x, double y, double z, CallbackInfo ci) {
		Badges.nameTagEnd();
	}
}
