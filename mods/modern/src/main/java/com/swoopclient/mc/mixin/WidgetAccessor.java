package com.swoopclient.mc.mixin;

import net.minecraft.client.gui.components.AbstractWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** A widget's height (1.20.1 has no setter), for menus laid out by Swoop. */
@Mixin(AbstractWidget.class)
public interface WidgetAccessor {
	@Accessor("height")
	void swoop$setHeight(int height);

	/** Before 1.16 widgets have no getHeight(). */
	@Accessor("height")
	int swoop$height();
}
