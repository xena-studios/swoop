package com.swoopclient.mc.core;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.mc.core.loader.LoaderImpl;

import java.util.ArrayList;
import java.util.List;

/**
 * Other mods that already do one of Swoop's jobs. Swoop hands the job over instead of doing
 * it twice: the matching module stays off and reads "Provided by <mod>" in settings. Mods
 * Swoop simply works alongside are listed too, for the "Other mods" note. The full list and
 * the reasoning are in docs/mod-modern.md, "Other mods".
 */
public final class Integrations {
	/** mod id, display name, Swoop module ids it takes over (empty: works alongside). */
	private static final Object[][] KNOWN = {
			{"zoomify", "Zoomify", new String[] {"zoom"}},
			{"ok_zoomer", "Ok Zoomer", new String[] {"zoom"}},
			{"logical_zoom", "Logical Zoom", new String[] {"zoom"}},
			{"betterf3", "BetterF3", new String[] {"betterf3"}},
			{"skinlayers3d", "3D Skin Layers", new String[] {"skins3d"}},
			{"xaerominimap", "Xaero's Minimap", new String[] {"waypoints"}},
			{"journeymap", "JourneyMap", new String[] {"waypoints"}},
			{"sodium", "Sodium", new String[0]},
			{"embeddium", "Embeddium", new String[0]},
			{"oculus", "Oculus", new String[0]},
			{"iris", "Iris", new String[0]},
			{"modmenu", "Mod Menu", new String[0]},
			{"main_menu_credits", "Main Menu Credits", new String[0]},
			{"dynamic_fps", "Dynamic FPS", new String[0]},
			{"debugify", "Debugify", new String[0]},
			{"controlify", "Controlify", new String[0]},
	};

	/** Shown under Quality of life as "Other mods": what Swoop found and what it handed over. */
	public static final Module NOTE = new Module("othermods", "Other mods", Category.QOL, true)
			.alwaysOn()
			.notServerBlockable();

	private static final List<String> HANDED_OVER = new ArrayList<String>();
	private static final List<String> ALONGSIDE = new ArrayList<String>();

	private Integrations() {
	}

	public static void register(Modules modules) {
		modules.register(NOTE);
	}

	/** After every module is registered: hand over jobs other mods already do. */
	public static void apply(Modules modules) {
		HANDED_OVER.clear();
		ALONGSIDE.clear();
		for (Object[] k : KNOWN) {
			if (!LoaderImpl.isModLoaded((String) k[0])) {
				continue;
			}
			String name = (String) k[1];
			String[] jobs = (String[]) k[2];
			boolean took = false;
			for (String id : jobs) {
				Module m = modules.get(id);
				if (m != null) {
					m.setProvidedBy(name);
					HANDED_OVER.add(name + " (" + m.name() + ")");
					took = true;
				}
			}
			if (!took) {
				ALONGSIDE.add(name);
			}
		}
		NOTE.describe(describe());
		if (!HANDED_OVER.isEmpty() || !ALONGSIDE.isEmpty()) {
			SwoopCore.LOG.info("Swoop: other mods - handed over: {}; alongside: {}", HANDED_OVER, ALONGSIDE);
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
