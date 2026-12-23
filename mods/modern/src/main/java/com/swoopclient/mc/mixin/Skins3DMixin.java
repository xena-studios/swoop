package com.swoopclient.mc.mixin;

//? if >=1.15 {
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
//?}
import com.swoopclient.mc.skins.Skins3D;
import net.minecraft.client.model.geom.ModelPart;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** 3D skin layers: a player's outer-layer parts are drawn as cubes (see {@link Skins3D}). */
@Mixin(ModelPart.class)
public abstract class Skins3DMixin {
	//? if >=1.21 {
	@Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;III)V", at = @At("HEAD"), cancellable = true)
	private void swoop$layer(PoseStack pose, VertexConsumer buffer, int light, int overlay, int color, CallbackInfo ci) {
		if (Skins3D.render((ModelPart) (Object) this, pose, buffer, light, overlay, color)) {
			ci.cancel();
		}
	}
	//?} else if <1.15 {
	/*@Inject(method = "render(F)V", at = @At("HEAD"), cancellable = true)
	private void swoop$layer(float scale, CallbackInfo ci) {
		if (Skins3D.renderGl((ModelPart) (Object) this, scale)) {
			ci.cancel();
		}
	}
	*///?} else {
	/*@Inject(method = "render(Lcom/mojang/blaze3d/vertex/PoseStack;Lcom/mojang/blaze3d/vertex/VertexConsumer;IIFFFF)V", at = @At("HEAD"), cancellable = true)
	private void swoop$layer(PoseStack pose, VertexConsumer buffer, int light, int overlay, float r, float g, float b, float a, CallbackInfo ci) {
		int color = Math.round(a * 255) << 24 | Math.round(r * 255) << 16 | Math.round(g * 255) << 8 | Math.round(b * 255);
		if (Skins3D.render((ModelPart) (Object) this, pose, buffer, light, overlay, color)) {
			ci.cancel();
		}
	}
	*///?}
}
