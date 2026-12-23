package com.swoopclient.mc.skins;

import com.swoopclient.mc.platform.Mc;

import java.io.File;

/** Where the game keeps downloaded skins (assets/skins), read through Swoop's accessors. */
final class SkinFiles {
	private static File dir;

	private SkinFiles() {
	}

	static synchronized File directory() {
		if (dir == null) {
			try {
				//? if >=26 {
				// 26.x runs on Mojang's own names on every loader, so plain reflection finds them.
				java.lang.reflect.Field f = Mc.client().getSkinManager().getClass().getDeclaredField("skinTextures");
				f.setAccessible(true);
				Object cache = f.get(Mc.client().getSkinManager());
				java.lang.reflect.Field root = cache.getClass().getDeclaredField("root");
				root.setAccessible(true);
				dir = ((java.nio.file.Path) root.get(cache)).toFile();
				//?} else if >=1.20.2 {
				/*// Obfuscated names at run time: find the texture caches by type (they all share one root).
				Object manager = Mc.client().getSkinManager();
				for (java.lang.reflect.Field f : net.minecraft.client.resources.SkinManager.class.getDeclaredFields()) {
					if (dir != null || java.lang.reflect.Modifier.isStatic(f.getModifiers())
							|| f.getType().getDeclaringClass() != net.minecraft.client.resources.SkinManager.class) {
						continue;
					}
					f.setAccessible(true);
					Object cache = f.get(manager);
					for (java.lang.reflect.Field root : f.getType().getDeclaredFields()) {
						if (root.getType() == java.nio.file.Path.class && cache != null) {
							root.setAccessible(true);
							dir = ((java.nio.file.Path) root.get(cache)).toFile();
							break;
						}
					}
				}
				*///?} else {
				/*dir = ((com.swoopclient.mc.mixin.SkinManagerAccessor) Mc.client().getSkinManager()).swoop$skinsDirectory();
				*///?}
			} catch (Throwable t) {
				return null;
			}
		}
		return dir;
	}
}
