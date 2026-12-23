package com.swoopclient.mc.social.mixin;

import com.swoopclient.mc.social.Badges;
import net.minecraft.client.font.TextRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * The Swoop badge before a badged player's name ({@link Badges}): while the tab list or a name
 * tag is drawn, an armed name measures wider by the badge and is drawn that far to the right,
 * with the badge in front. Every other text is left alone.
 */
@Mixin(TextRenderer.class)
public abstract class SocialFontMixin {
	//? if <1.8 {
	/*@Inject(method = "draw(Ljava/lang/String;IIIZ)I", at = @At("HEAD"), cancellable = true)
	private void swoop$badge(String text, int x, int y, int color, boolean shadow, CallbackInfoReturnable<Integer> cir) {
	*///?} else {
	@Inject(method = "draw(Ljava/lang/String;FFIZ)I", at = @At("HEAD"), cancellable = true)
	private void swoop$badge(String text, float x, float y, int color, boolean shadow, CallbackInfoReturnable<Integer> cir) {
	//?}
		if (!Badges.armed(text) || !Badges.enter()) {
			return;
		}
		try {
			int end = ((TextRenderer) (Object) this).draw(text, x + Badges.OFFSET, y, color, shadow);
			Badges.draw(x, y, color);
			cir.setReturnValue(end);
		} finally {
			Badges.exit();
		}
	}

	@Inject(method = "getStringWidth(Ljava/lang/String;)I", at = @At("RETURN"), cancellable = true)
	private void swoop$badgeWidth(String text, CallbackInfoReturnable<Integer> cir) {
		if (Badges.armed(text)) {
			cir.setReturnValue(cir.getReturnValue() + Badges.OFFSET);
		}
	}
}
