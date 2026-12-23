package com.swoopclient.mc.mixin;

import org.spongepowered.asm.mixin.Mixin;
//? if >=26.4 {
import com.swoopclient.mc.tweaks.MobsOutOfView;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Skips the full visibility check of mobs well outside the view (see MobsOutOfView). */
@Mixin(net.minecraft.client.renderer.extract.LevelExtractor.class)
public abstract class MobsOutOfViewMixin {
	@Inject(method = "isEntityVisible", at = @At("HEAD"), cancellable = true, require = 0)
	private void swoop$skip(Entity entity, Frustum view, double x, double y, double z, float partial, long fade, CallbackInfoReturnable<Boolean> cir) {
		if (MobsOutOfView.skip(entity, view)) {
			cir.setReturnValue(false);
		}
	}
}
//?} else {
/*/^* Only 26.4 and up checks its entities here. ^/
@Mixin(net.minecraft.client.renderer.GameRenderer.class)
public abstract class MobsOutOfViewMixin {
}
*///?}
