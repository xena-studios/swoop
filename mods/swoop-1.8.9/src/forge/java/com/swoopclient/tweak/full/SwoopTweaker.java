package com.swoopclient.tweak.full;

import net.minecraft.launchwrapper.ITweaker;
import net.minecraft.launchwrapper.Launch;
import net.minecraft.launchwrapper.LaunchClassLoader;
import org.spongepowered.asm.launch.MixinBootstrap;

import java.io.File;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.List;

/** Swoop's TweakClass on Forge: same job as Core's CoreTweaker, for the full mod's mixin configs. */
public class SwoopTweaker implements ITweaker {
	@Override
	@SuppressWarnings("unchecked")
	public void acceptOptions(List<String> args, File gameDir, File assetsDir, String profile) {
		// Not in the constructor: LaunchWrapper is iterating this list while it builds tweakers.
		List<String> tweaks = (List<String>) Launch.blackboard.get("TweakClasses");
		String mixin = "org.spongepowered.asm.launch.MixinTweaker";
		if (tweaks != null && !tweaks.contains(mixin)) {
			tweaks.add(mixin);
		}
	}

	@Override
	public void injectIntoClassLoader(LaunchClassLoader classLoader) {
		// Register this jar with Mixin: it then reads the jar's MixinConfigs and has FML load the
		// jar as a mod too (ForceLoadAsMod), which Mixin only does for jars it knows about.
		MixinBootstrap.init();
		try {
			addContainer(getClass().getProtectionDomain().getCodeSource().getLocation().toURI());
		} catch (URISyntaxException e) {
			throw new IllegalStateException("Swoop: can't find its own jar", e);
		}
	}

	/**
	 * Registers the jar with whichever Mixin runs: the first jar on the class path that has Mixin
	 * decides which one (MixinBooter's or UniMixins' when installed, else the one bundled here),
	 * so this works with Mixin 0.8 (a container handle) and 0.7 (the jar's URI) alike.
	 */
	private static void addContainer(URI jar) {
		Object platform = MixinBootstrap.getPlatform();
		try {
			Object container = jar;
			Class<?> type = URI.class;
			try {
				Class<?> handle = Class.forName("org.spongepowered.asm.launch.platform.container.ContainerHandleURI");
				container = handle.getConstructor(URI.class).newInstance(jar);
				type = Class.forName("org.spongepowered.asm.launch.platform.container.IContainerHandle");
			} catch (ClassNotFoundException e) {
				// Mixin 0.7: no container handles.
			}
			platform.getClass().getMethod("addContainer", type).invoke(platform, container);
		} catch (ReflectiveOperationException e) {
			throw new IllegalStateException("Swoop: can't register its jar with Mixin", e);
		}
	}

	@Override
	public String getLaunchTarget() {
		return null;
	}

	@Override
	public String[] getLaunchArguments() {
		return new String[0];
	}
}
