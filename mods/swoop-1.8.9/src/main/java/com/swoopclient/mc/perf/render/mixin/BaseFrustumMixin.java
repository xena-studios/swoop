package com.swoopclient.mc.perf.render.mixin;

import com.swoopclient.mc.perf.Perf;
import net.minecraft.client.render.BaseFrustum;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * perf.renderer: box-in-frustum with one corner per plane instead of eight. A box is outside a
 * plane only if its corner furthest along the plane's normal is; that corner is evaluated with
 * exactly vanilla's expression, so the answer is the same, with a sixth of the work. Used for
 * every section and entity visibility test.
 */
@Mixin(BaseFrustum.class)
public abstract class BaseFrustumMixin {
	@Shadow
	public float[][] homogeneousCoordinates;

	@Inject(method = "isInFrustum", at = @At("HEAD"), cancellable = true)
	private void swoopRender$isInFrustum(double minX, double minY, double minZ, double maxX, double maxY, double maxZ,
			CallbackInfoReturnable<Boolean> cir) {
		if (!Perf.on(Perf.renderer)) {
			return;
		}
		float[][] planes = homogeneousCoordinates;
		for (int i = 0; i < 6; i++) {
			float[] p = planes[i];
			double x = p[0] > 0 ? maxX : minX;
			double y = p[1] > 0 ? maxY : minY;
			double z = p[2] > 0 ? maxZ : minZ;
			if ((double) p[0] * x + (double) p[1] * y + (double) p[2] * z + (double) p[3] <= 0.0) {
				cir.setReturnValue(false);
				return;
			}
		}
		cir.setReturnValue(true);
	}
}
