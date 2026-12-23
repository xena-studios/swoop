package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.EntityCulling;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;

/** A "hidden behind walls" flag on every entity, written by the culling thread. */
@Mixin(Entity.class)
public abstract class EntityCullableMixin implements EntityCulling.Cullable {
	@Unique
	private volatile boolean swoop$culled;

	@Override
	public boolean swoop$isCulled() {
		return swoop$culled;
	}

	@Override
	public void swoop$setCulled(boolean culled) {
		swoop$culled = culled;
	}
}
