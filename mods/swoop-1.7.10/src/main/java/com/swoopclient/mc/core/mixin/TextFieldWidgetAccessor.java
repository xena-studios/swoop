package com.swoopclient.mc.core.mixin;

import net.minecraft.client.gui.widget.TextFieldWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Mutable;
import org.spongepowered.asm.mixin.gen.Accessor;

/** 1.7.10 keeps a text field's position private and final (1.8 made it public). */
@Mixin(TextFieldWidget.class)
public interface TextFieldWidgetAccessor {
	@Accessor("x")
	int swoop$x();

	@Accessor("y")
	int swoop$y();

	@Mutable
	@Accessor("x")
	void swoop$setX(int x);

	@Mutable
	@Accessor("y")
	void swoop$setY(int y);
}
