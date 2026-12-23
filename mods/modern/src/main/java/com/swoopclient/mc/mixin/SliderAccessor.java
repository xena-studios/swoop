package com.swoopclient.mc.mixin;

import net.minecraft.client.gui.components.AbstractSliderButton;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** Where a vanilla slider's handle is (0..1), for {@link com.swoopclient.mc.menus.VanillaButtons}. */
@Mixin(AbstractSliderButton.class)
public interface SliderAccessor {
	@Accessor("value")
	double swoop$value();
}
