package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.EntityCulling;
import net.minecraft.client.renderer.entity.EntityRenderDispatcher;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;
//? if >=1.15 {
import net.minecraft.client.renderer.culling.Frustum;
//?} else {
/*import net.minecraft.client.renderer.culling.Culler;
*///?}

/** perf.entityculling: entities hidden behind walls aren't drawn (their shadows and name tags neither). */
@Mixin(EntityRenderDispatcher.class)
public abstract class EntityRenderDispatcherMixin {
	@Inject(method = "shouldRender", at = @At("HEAD"), cancellable = true)
	//? if >=26.3 {
	private void swoopPerf$cull(Entity entity, Frustum frustum, double x, double y, double z, float partialTicks, CallbackInfoReturnable<Boolean> cir) {
	//?} else if >=1.15 {
	/*private void swoopPerf$cull(Entity entity, Frustum frustum, double x, double y, double z, CallbackInfoReturnable<Boolean> cir) {
	*///?} else {
	/*private void swoopPerf$cull(Entity entity, Culler culler, double x, double y, double z, CallbackInfoReturnable<Boolean> cir) {
	*///?}
		if (EntityCulling.hidden(entity)) {
			cir.setReturnValue(false);
		}
	}
}
