package net.minecraftforge.fml.common;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Compile-only stand-in for the {@code @Mod} of Forge 1.8.9 to 1.12.2 (never packaged; Forge provides the real
 * one at run time). Only the attributes Swoop sets are declared.
 */
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.TYPE)
public @interface Mod {
	String modid();

	String name() default "";

	String version() default "";

	String dependencies() default "";

	boolean clientSideOnly() default false;

	String acceptedMinecraftVersions() default "";

	String acceptableRemoteVersions() default "";

	/** An {@code IModGuiFactory} class name: the Config button in the mod list. */
	String guiFactory() default "";
}
