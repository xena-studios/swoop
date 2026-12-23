package com.swoopclient.mc.perf.render.mixin;

import com.swoopclient.mc.perf.render.RegionSlots;
import com.swoopclient.mc.perf.render.Slot;
import com.swoopclient.mc.perf.render.Terrain1710;
import net.minecraft.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.Unique;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * perf.renderer on 1.7.10 (Terrain1710): a section's solid pass goes into the region buffers as
 * it compiles, and its slots are freed when it moves or stops drawing. (1.7.10's yarn calls the
 * section renderer BufferBuilder.)
 */
@Mixin(net.minecraft.client.render.BufferBuilder.class)
public abstract class ChunkCompileMixin implements RegionSlots {
	@Shadow
	public int field_1781;
	@Shadow
	public int field_1782;
	@Shadow
	public int field_1783;
	@Shadow
	public boolean[] field_1791;

	@Unique
	private Slot[] swoopRender$slots;

	@Override
	public Slot[] swoop$regionSlots() {
		if (swoopRender$slots == null) {
			swoopRender$slots = new Slot[2];
		}
		return swoopRender$slots;
	}

	/** A pass's display list was opened: from here its quads may go to the region buffers. */
	@Inject(method = "method_6875", at = @At("TAIL"))
	private void swoopRender$beginPass(int pass, CallbackInfo ci) {
		Terrain1710.beginPass(pass);
	}

	@Redirect(method = "method_6873", at = @At(value = "INVOKE", target = "Lnet/minecraft/client/render/Tessellator;end()I"))
	private int swoopRender$endPass(net.minecraft.client.render.Tessellator tess, int pass, LivingEntity camera) {
		if (Terrain1710.captures(pass)) {
			return Terrain1710.capture(this, field_1781, field_1782, field_1783, tess);
		}
		return tess.end();
	}

	/** A rebuild that left the solid pass empty frees what it stored before. */
	@Inject(method = "method_6874", at = @At("TAIL"))
	private void swoopRender$rebuilt(LivingEntity camera, CallbackInfo ci) {
		if (swoopRender$slots != null && swoopRender$slots[0] != null && field_1791[0]) {
			Terrain1710.emptied(this);
		}
	}

	/** Moved (the grid follows the camera) or stopped drawing. */
	@Inject(method = "method_1312", at = @At("HEAD"))
	private void swoopRender$reset(CallbackInfo ci) {
		if (swoopRender$slots != null) {
			Terrain1710.free(this);
		}
	}
}
