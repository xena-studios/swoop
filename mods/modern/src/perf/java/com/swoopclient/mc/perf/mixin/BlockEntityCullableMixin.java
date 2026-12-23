package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.EntityCulling;
import net.minecraft.world.level.block.entity.BlockEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Unique;

/** A "hidden behind walls" flag on every block entity, written by the culling thread. */
@Mixin(BlockEntity.class)
public abstract class BlockEntityCullableMixin implements EntityCulling.Cullable {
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
