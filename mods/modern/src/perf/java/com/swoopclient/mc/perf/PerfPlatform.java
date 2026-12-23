package com.swoopclient.mc.perf;

/**
 * Installed mods, found by reflection so the same code runs on Fabric (and Quilt) and Forge. Not
 * {@code LoaderImpl}: {@link PerfMixinPlugin} asks while Mixin starts, before any game class may load.
 */
public final class PerfPlatform {
	private PerfPlatform() {}

	/** Whether a mod with this id is loaded, on Fabric (or Quilt) or Forge. */
	public static boolean modLoaded(String id) {
		if (fabricModLoaded(id)) {
			return true;
		}
		try {
			Class<?> c = Class.forName("net.minecraftforge.fml.ModList");
			try {
				return (Boolean) c.getMethod("isLoaded", String.class).invoke(c.getMethod("get").invoke(null), id);
			} catch (NoSuchMethodException e) {
				return (Boolean) c.getMethod("isLoaded", String.class).invoke(null, id); // static from Forge 26
			}
		} catch (Throwable e) {
			// Forge's loading-time list, for a check made before the mod list exists.
			try {
				Class<?> fml = Class.forName("net.minecraftforge.fml.loading.FMLLoader");
				Object list = fml.getMethod("getLoadingModList").invoke(null);
				return list.getClass().getMethod("getModFileById", String.class).invoke(list, id) != null;
			} catch (Throwable e2) {
				return false;
			}
		}
	}

	/** Whether Fabric (or Quilt) has loaded a mod with this id; false on Forge. */
	public static boolean fabricModLoaded(String id) {
		try {
			Class<?> c = Class.forName("net.fabricmc.loader.api.FabricLoader");
			Object loader = c.getMethod("getInstance").invoke(null);
			return (Boolean) c.getMethod("isModLoaded", String.class).invoke(loader, id);
		} catch (Throwable e) {
			return false;
		}
	}
}
