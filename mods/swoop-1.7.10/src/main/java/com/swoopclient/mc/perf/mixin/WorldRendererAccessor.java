package com.swoopclient.mc.perf.mixin;

import net.minecraft.client.render.WorldRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

import java.util.List;

/** 1.7.10 only: the sections waiting to be built (its debug line doesn't show them), for the benchmark. */
@Mixin(WorldRenderer.class)
public interface WorldRendererAccessor {
	@Accessor("field_1911")
	List<?> swoopPerf$dirty();
}
