package com.swoopclient.mc.mixin;

//? if >=1.19 {
import net.minecraft.client.OptionInstance;
//?}
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.gen.Accessor;

/** An option's value without the slider's limits (Fullbright lights the world past 100%). */
//? if >=1.19 {
@Mixin(OptionInstance.class)
//?} else {
/*@Mixin(targets = "net.minecraft.client.OptionInstance") // not in the mixin list before 1.19 (options are plain fields)
*///?}
public interface OptionInstanceAccessor {
	@Accessor("value")
	Object swoop$value();

	@Accessor("value")
	void swoop$setValue(Object value);
}
