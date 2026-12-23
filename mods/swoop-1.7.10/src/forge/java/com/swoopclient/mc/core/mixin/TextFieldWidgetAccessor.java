// Forge 1.7.10 variant: Mixin 0.7.11 has no @Mutable on accessor methods; its setters write the
// field as is (the game's classes are Java 6, where the JVM lets a class set its own final field).
package com.swoopclient.mc.core.mixin;

import net.minecraft.client.gui.widget.TextFieldWidget;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** 1.7.10 keeps a text field's position private and final (1.8 made it public). */
@Mixin(TextFieldWidget.class)
public interface TextFieldWidgetAccessor {
	@Accessor("x")
	int swoop$x();

	@Accessor("y")
	int swoop$y();

	@Accessor("x")
	void swoop$setX(int x);

	@Accessor("y")
	void swoop$setY(int y);
}
