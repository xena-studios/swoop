package com.swoopclient.mc.tweaks.mixin;

import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.render.entity.LivingEntityRenderer;
import org.lwjgl.opengl.GL11;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/**
 * 1.7.10's version of the 1.8.9 mixin (same file in mods/swoop-1.8.9): hit colour. 1.7.10 sets
 * the red hurt tint with {@code glColor4f(brightness, 0, 0, 0.4)} before drawing the model again;
 * that call takes the chosen colour (still shaded by the brightness), and every other colour call
 * in the method is left as it is.
 */
@Mixin(LivingEntityRenderer.class)
public abstract class TweaksLivingEntityRendererMixin {
	@Redirect(method = "render(Lnet/minecraft/entity/LivingEntity;DDDFF)V", at = @At(value = "INVOKE",
			target = "Lorg/lwjgl/opengl/GL11;glColor4f(FFFF)V"))
	private void swoop$hurtTint(float r, float g, float b, float a) {
		if (g == 0.0F && b == 0.0F && a == 0.4F && Tweaks.hitColor != null && Tweaks.hitColor.isActive()) {
			int c = Tweaks.hitColorValue.argb();
			GL11.glColor4f((c >> 16 & 0xFF) / 255.0F * r, (c >> 8 & 0xFF) / 255.0F * r, (c & 0xFF) / 255.0F * r, (c >>> 24) / 255.0F);
			return;
		}
		GL11.glColor4f(r, g, b, a);
	}
}
