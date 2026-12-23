package com.swoopclient.mc.mixin;

import net.minecraft.client.gui.widget.OptionSliderWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** Where a vanilla options slider's handle is (0..1), so {@link ButtonWidgetMixin} can paint it. */
@Mixin(OptionSliderWidget.class)
public interface OptionSliderAccessor {
	@Accessor("value")
	float swoop$value();
}
