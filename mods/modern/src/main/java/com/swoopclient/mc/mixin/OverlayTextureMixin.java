package com.swoopclient.mc.mixin;

import com.swoopclient.mc.tweaks.HitColour;
//? if >=1.15 {
import net.minecraft.client.renderer.texture.OverlayTexture;
//?}
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;
//? if >=26.4 {
import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.renderpearl.api.textures.GpuTexture;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;
//?} else {
/*import com.mojang.blaze3d.platform.NativeImage;
import net.minecraft.client.renderer.texture.DynamicTexture;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Shadow;
*///?}

/** Hit Colour: lets Swoop rewrite the hurt tint (the top half of the 16x16 overlay texture). */
//? if >=1.15 {
@Mixin(OverlayTexture.class)
//?} else {
/*@Mixin(targets = "net.minecraft.client.renderer.texture.OverlayTexture") // not in the mixin list before 1.15
*///?}
public abstract class OverlayTextureMixin implements HitColour.Target {
	//? if >=26.4 {
	@Unique
	private GpuTexture swoop$texture;

	/** Vanilla lets go of the texture once its view exists; Swoop keeps it to write to later. */
	@Redirect(method = "<init>", at = @At(value = "INVOKE", target = "Lcom/mojang/renderpearl/api/textures/GpuTexture;close()V"))
	private void swoop$keep(GpuTexture texture) {
		swoop$texture = texture;
	}

	@Override
	public void swoop$write(NativeImage pixels) {
		pixels.writeToGpuTexture(RenderSystem.getDevice().createCommandEncoder(), swoop$texture);
	}
	//?} else if <1.15 {
	/*@Override
	public void swoop$write(NativeImage pixels) {
	}
	*///?} else {
	/*@Shadow
	@Final
	private DynamicTexture texture;

	@Override
	public void swoop$write(NativeImage pixels) {
		NativeImage target = texture.getPixels();
		for (int y = 0; y < 16; y++) {
			for (int x = 0; x < 16; x++) {
				//? if >=1.21.2 {
				target.setPixel(x, y, pixels.getPixel(x, y));
				//?} else {
				/^target.setPixelRGBA(x, y, pixels.getPixelRGBA(x, y));
				^///?}
			}
		}
		texture.upload();
	}
	*///?}
}
