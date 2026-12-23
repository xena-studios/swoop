package org.spongepowered.asm.launch;

import com.swoopclient.mixinloader.SwoopMixinService;
import cpw.mods.modlauncher.Launcher;
import cpw.mods.modlauncher.api.IEnvironment;
import cpw.mods.modlauncher.serviceapi.ILaunchPluginService;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
import org.spongepowered.asm.launch.platform.CommandLineOptions;
import org.spongepowered.asm.mixin.Mixins;
import org.spongepowered.asm.service.MixinService;

import java.io.IOException;
import java.lang.reflect.Field;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.jar.JarFile;
import java.util.jar.Manifest;

/**
 * Swoop's Mixin loader (see {@code com.swoopclient.mixinloader.MixinLoaderService}): the start
 * sequence Mixin's own ModLauncher service runs, for ModLauncher 2. In Mixin's package because
 * {@link MixinBootstrap}'s start steps are package-private.
 */
public final class MixinStart {
	private static final Logger LOG = LogManager.getLogger("Swoop Mixin");
	private static SwoopMixinPlugin plugin;

	private MixinStart() {
	}

	/** Mixin's subsystem and service, and the launch plugin that runs it on each class. */
	public static void initialize(IEnvironment env) {
		MixinBootstrap.start();
		SwoopMixinService service = (SwoopMixinService) MixinService.getService();
		plugin = new SwoopMixinPlugin();
		service.onInit(plugin);
		plugin.processors.addAll(service.getProcessors());
		register(plugin);
		LOG.info("Mixin {} started by Swoop's loader", MixinBootstrap.VERSION);
	}

	/** Before the game: the mixin configs of every jar in mods/, then Mixin's default phase. */
	public static void beginScanning(IEnvironment env) {
		SwoopMixinService service = (SwoopMixinService) MixinService.getService();
		List<String> configs = new ArrayList<String>();
		Path mods = modsDir(env);
		if (mods != null && Files.isDirectory(mods)) {
			try (DirectoryStream<Path> jars = Files.newDirectoryStream(mods, "*.jar")) {
				for (Path jar : jars) {
					try (JarFile f = new JarFile(jar.toFile())) {
						Manifest m = f.getManifest();
						String list = m == null ? null : m.getMainAttributes().getValue("MixinConfigs");
						if (list == null) {
							continue;
						}
						service.addJar(jar);
						for (String c : list.split(",")) {
							if (!c.trim().isEmpty()) {
								configs.add(c.trim());
							}
						}
					}
				}
			} catch (IOException e) {
				LOG.error("Could not list {}", mods, e);
			}
		}
		MixinBootstrap.doInit(CommandLineOptions.defaultArgs());
		for (String c : configs) {
			Mixins.addConfiguration(c);
		}
		MixinBootstrap.inject();
		service.onStartup();
		LOG.info("Mixin configs from mods/: {}", configs);
	}

	private static Path modsDir(IEnvironment env) {
		return env.getProperty(IEnvironment.Keys.GAMEDIR.get()).map(p -> p.resolve("mods")).orElse(null);
	}

	/** ModLauncher 2 finds launch plugins only on its own class path: add Mixin's to its list. */
	@SuppressWarnings("unchecked")
	private static void register(ILaunchPluginService p) {
		try {
			Field handlerField = Launcher.class.getDeclaredField("launchPlugins");
			handlerField.setAccessible(true);
			Object handler = handlerField.get(Launcher.INSTANCE);
			Field pluginsField = handler.getClass().getDeclaredField("plugins");
			pluginsField.setAccessible(true);
			((Map<String, ILaunchPluginService>) pluginsField.get(handler)).put(p.name(), p);
		} catch (ReflectiveOperationException e) {
			throw new IllegalStateException("Could not register Mixin's launch plugin with ModLauncher", e);
		}
	}
}
