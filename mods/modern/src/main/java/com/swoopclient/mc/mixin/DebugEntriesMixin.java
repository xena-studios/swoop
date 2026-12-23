package com.swoopclient.mc.mixin;

import org.spongepowered.asm.mixin.Mixin;
//? if >=26.4 {
import com.swoopclient.mc.debug.BetterF3;
import com.swoopclient.mc.debug.KeptDebugGroups;
import com.swoopclient.mc.debug.KeptDebugLines;
import net.minecraft.client.gui.components.debug.DebugScreenDisplayer;
import net.minecraft.client.gui.components.debug.DebugScreenEntry;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.chunk.LevelChunk;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
//?}

/** Better F3: the entries write their lines once a tick instead of every frame (see KeptDebugLines). */
@Mixin(net.minecraft.client.gui.components.DebugScreenOverlay.class)
public abstract class DebugEntriesMixin {
	//? if >=26.4 {
	@Redirect(method = "extractRenderState", at = @At(value = "INVOKE",
			target = "Lnet/minecraft/client/gui/components/debug/DebugScreenEntry;display(Lnet/minecraft/client/gui/components/debug/DebugScreenDisplayer;Lnet/minecraft/world/level/Level;Lnet/minecraft/world/level/chunk/LevelChunk;Lnet/minecraft/world/level/chunk/LevelChunk;)V"),
			require = 0)
	private void swoop$entry(DebugScreenEntry entry, DebugScreenDisplayer out, Level level, LevelChunk client, LevelChunk server) {
		if (!BetterF3.active() || KeptDebugLines.wants(out, level)) {
			entry.display(out, level, client, server);
		}
	}

	// The first look at the groups, right after the entries' loop.
	@Inject(method = "extractRenderState", at = @At(value = "INVOKE", target = "Ljava/util/Map;get(Ljava/lang/Object;)Ljava/lang/Object;", ordinal = 0), require = 0)
	private void swoop$entriesDone(CallbackInfo ci) {
		if (BetterF3.active()) {
			KeptDebugLines.done();
		}
	}

	// Vanilla's own "F3 is closed" and "other entries are on" paths.
	@Inject(method = "clearColumnCache", at = @At("HEAD"), require = 0)
	private void swoop$forget(CallbackInfo ci) {
		KeptDebugLines.clear();
		KeptDebugGroups.clear();
	}
	//?}
}
