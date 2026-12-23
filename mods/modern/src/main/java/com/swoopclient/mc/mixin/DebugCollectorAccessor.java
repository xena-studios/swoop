package com.swoopclient.mc.mixin;

import org.spongepowered.asm.mixin.Mixin;
//? if >=26.4 {
import net.minecraft.client.gui.components.debug.DebugGroup;
import net.minecraft.client.gui.components.debug.DebugGroupContents;
import org.spongepowered.asm.mixin.gen.Accessor;

import java.util.Map;

/** What vanilla's F3 collector has gathered (see KeptDebugLines). */
@Mixin(targets = "net.minecraft.client.gui.components.DebugScreenOverlay$1")
public interface DebugCollectorAccessor {
	@Accessor("val$leftPriority")
	DebugGroupContents swoop$left();

	@Accessor("val$rightPriority")
	DebugGroupContents swoop$right();

	@Accessor("val$groups")
	Map<DebugGroup, DebugGroupContents> swoop$groups();
}
//?} else {
/*/^* Only 26.4 and up gathers F3's lines this way. ^/
@Mixin(net.minecraft.client.gui.components.DebugScreenOverlay.class)
public interface DebugCollectorAccessor {
}
*///?}
