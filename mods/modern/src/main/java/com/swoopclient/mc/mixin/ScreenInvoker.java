package com.swoopclient.mc.mixin;

import net.minecraft.client.gui.screens.Screen;
import org.spongepowered.asm.mixin.Mixin;
//? if <1.15 {
/*import net.minecraft.client.gui.components.AbstractWidget;
import org.spongepowered.asm.mixin.gen.Invoker;
*///?}

/**
 * Before 1.15 the title and pause screen mixins don't extend {@link Screen}: on Forge there
 * (ModLauncher 4 with the Mixin Swoop Core boots) reading a mixin class that extends a game class
 * loads that class too early. They add their buttons through this instead. Listed only before 1.15.
 */
@Mixin(Screen.class)
public interface ScreenInvoker {
	//? if <1.15 {
	/*@Invoker("addButton")
	AbstractWidget swoop$addButton(AbstractWidget widget);
	*///?}
}
