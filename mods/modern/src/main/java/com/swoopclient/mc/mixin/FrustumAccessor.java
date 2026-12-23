package com.swoopclient.mc.mixin;

import org.spongepowered.asm.mixin.Mixin;
//? if >=26.4 {
import org.joml.FrustumIntersection;
import org.spongepowered.asm.mixin.gen.Accessor;
//?}

/** The view's planes (see MobsOutOfView). */
@Mixin(net.minecraft.client.renderer.culling.Frustum.class)
public interface FrustumAccessor {
	//? if >=26.4 {
	@Accessor("intersection")
	FrustumIntersection swoop$planes();
	//?}
}
