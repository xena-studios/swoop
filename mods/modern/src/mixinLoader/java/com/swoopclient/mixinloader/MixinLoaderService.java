package com.swoopclient.mixinloader;

import cpw.mods.modlauncher.api.IEnvironment;
import cpw.mods.modlauncher.api.ITransformationService;
import cpw.mods.modlauncher.api.ITransformer;
import cpw.mods.modlauncher.api.IncompatibleEnvironmentException;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
import org.spongepowered.asm.launch.MixinStart;

import java.lang.reflect.Method;
import java.net.URL;
import java.net.URLClassLoader;
import java.util.Collections;
import java.util.List;
import java.util.Set;

/**
 * Swoop's Mixin loader for Forge 1.13.2 (ModLauncher 2), which ships no Mixin and which neither
 * Mixin's own ModLauncher service (ModLauncher 4 and later) nor MixinBootstrap (the same) runs on.
 * FML finds this jar in {@code mods/} by its ModLauncher service file and starts it before the
 * game: it puts the Mixin it carries on the game's class path, starts Mixin with a service made
 * for this ModLauncher ({@code SwoopMixinService}), registers the launch plugin that hands each
 * game class to Mixin ({@code org.spongepowered.asm.launch.SwoopMixinPlugin}), and adds the
 * mixin configs named by the {@code MixinConfigs} manifest attribute of the jars in {@code mods/}
 * (Swoop Core's, Swoop's, anyone else's). docs/modern-status.md, "Mixin on Forge 1.13.2".
 */
public final class MixinLoaderService implements ITransformationService {
	static final Logger LOG = LogManager.getLogger("Swoop Mixin");

	static {
		// Before any Mixin class is touched: the game's classes must see the same Mixin (callbacks).
		addToClassPath();
	}

	private boolean active = true;

	@Override
	public String name() {
		return "swoop_mixin";
	}

	@Override
	public void onLoad(IEnvironment env, Set<String> otherServices) throws IncompatibleEnvironmentException {
		if (otherServices.contains("mixin") || otherServices.contains("mixinbootstrap")) {
			// Another Mixin is already here: it loads Swoop's configs from their manifests too.
			LOG.info("Another Mixin service is present ({}); Swoop's stands aside", otherServices);
			active = false;
		}
	}

	@Override
	public void initialize(IEnvironment env) {
		if (active) {
			MixinStart.initialize(env);
		}
	}

	@Override
	public void beginScanning(IEnvironment env) {
		if (active) {
			MixinStart.beginScanning(env);
		}
	}

	@SuppressWarnings("rawtypes")
	@Override
	public List<ITransformer> transformers() {
		return Collections.emptyList();
	}

	/** This jar on the system class path (Java 8's application class loader is a URLClassLoader). */
	private static void addToClassPath() {
		try {
			URL self = MixinLoaderService.class.getProtectionDomain().getCodeSource().getLocation();
			ClassLoader system = ClassLoader.getSystemClassLoader();
			if (!(system instanceof URLClassLoader)) {
				throw new IllegalStateException("needs Java 8 (the system class loader is " + system.getClass().getName() + ")");
			}
			for (URL u : ((URLClassLoader) system).getURLs()) {
				if (u.equals(self)) {
					return;
				}
			}
			Method add = URLClassLoader.class.getDeclaredMethod("addURL", URL.class);
			add.setAccessible(true);
			add.invoke(system, self);
		} catch (Exception e) {
			throw new IllegalStateException("Swoop's Mixin loader could not join the class path", e);
		}
	}
}
