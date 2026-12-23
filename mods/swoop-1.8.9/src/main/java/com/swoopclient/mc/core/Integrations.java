package com.swoopclient.mc.core;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;

import java.util.ArrayList;
import java.util.List;

/**
 * Other mods that already do one of Swoop's jobs, as on the modern versions
 * (docs/mod-modern.md, "Other mods"). Swoop hands the job over instead of doing it twice: the
 * matching module stays off and reads "Provided by <mod>" in settings. Mods Swoop simply works
 * alongside are listed too, for the "Other mods" note under Quality of life. Checked on the first
 * client tick, when every mod has loaded (Legacy Fabric and Forge alike).
 */
public final class Integrations {
	/** mod id, display name, Swoop module ids it takes over (empty: works alongside). */
	private static final Object[][] KNOWN = {
			{"skinlayers3d", "3D Skin Layers", new String[] {"skins3d"}},
			{"xaerominimap", "Xaero's Minimap", new String[] {"waypoints"}},
			{"xaerominimapfair", "Xaero's Minimap", new String[] {"waypoints"}},
			{"journeymap", "JourneyMap", new String[] {"waypoints"}},
			{"voxelmap", "VoxelMap", new String[] {"waypoints"}},
			{"entityculling", "Entity Culling", new String[0]},
			{"patcher", "Patcher", new String[0]},
			{"vintagefix", "VintageFix", new String[0]},
			{"foamfix", "FoamFix", new String[0]},
			{"phosphor", "Phosphor", new String[0]},
			{"phosphor-legacy", "Phosphor", new String[0]},
			{"celeritas", "Celeritas", new String[0]},
			{"nothirium", "Nothirium", new String[0]},
			{"jei", "JEI", new String[0]},
			{"modmenu", "Mod Menu", new String[0]},
	};

	/** Shown under Quality of life as "Other mods": what Swoop found and what it handed over. */
	public static final Module NOTE = new Module("othermods", "Other mods", Category.QOL, true)
			.alwaysOn()
			.notServerBlockable();

	private static final List<String> HANDED_OVER = new ArrayList<String>();
	private static final List<String> ALONGSIDE = new ArrayList<String>();
	/** Names already listed (some mods have two ids). */
	private static final List<String> SEEN = new ArrayList<String>();
	private static boolean applied;

	private Integrations() {
	}

	public static void register(Modules modules) {
		modules.register(NOTE);
		NOTE.describe(describe());
	}

	/** Once, after every mod has loaded (the first client tick): hand over jobs other mods do. */
	public static void applyOnce(Modules modules) {
		if (applied) {
			return;
		}
		applied = true;
		for (Object[] k : KNOWN) {
			String name = (String) k[1];
			if (SEEN.contains(name) || !Platform.isModLoaded((String) k[0])) {
				continue;
			}
			SEEN.add(name);
			boolean took = false;
			for (String id : (String[]) k[2]) {
				Module m = modules.get(id);
				if (m != null && m.providedBy() == null) {
					m.setProvidedBy(name);
					HANDED_OVER.add(name + " (" + m.name() + ")");
					took = true;
				}
			}
			if (!took) {
				ALONGSIDE.add(name);
			}
		}
		if (Platform.optiFine()) {
			Module zoom = modules.get("zoom");
			if (zoom != null && "OptiFine".equals(zoom.providedBy())) {
				HANDED_OVER.add("OptiFine (" + zoom.name() + ")");
			} else {
				ALONGSIDE.add("OptiFine");
			}
		}
		NOTE.describe(describe());
		if (!HANDED_OVER.isEmpty() || !ALONGSIDE.isEmpty()) {
			SwoopCore.LOGGER.info("Swoop: other mods - handed over: {}; alongside: {}", HANDED_OVER, ALONGSIDE);
		}
	}

	private static String describe() {
		if (HANDED_OVER.isEmpty() && ALONGSIDE.isEmpty()) {
			return "No overlapping mods found.";
		}
		StringBuilder b = new StringBuilder();
		if (!HANDED_OVER.isEmpty()) {
			b.append("Left to: ").append(join(HANDED_OVER)).append(". ");
		}
		if (!ALONGSIDE.isEmpty()) {
			b.append("Works with: ").append(join(ALONGSIDE)).append('.');
		}
		return b.toString().trim();
	}

	private static String join(List<String> parts) {
		StringBuilder b = new StringBuilder();
		for (int i = 0; i < parts.size(); i++) {
			if (i > 0) {
				b.append(", ");
			}
			b.append(parts.get(i));
		}
		return b.toString();
	}
}
