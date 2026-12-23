package com.swoopclient.mc.gui;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.settings.BoolSetting;

/** Settings for Swoop's own menus. */
public final class Interface extends Module {
	public static final Interface MODULE = new Interface();

	public final BoolSetting reduceMotion;
	public final BoolSetting blur;

	private Interface() {
		super("interface", "Interface", Category.QOL, true);
		describe("How Swoop's menus look and move.");
		alwaysOn();
		notServerBlockable();
		reduceMotion = add(new BoolSetting("reduceMotion", "Reduce motion", false));
		blur = add(new BoolSetting("blur", "Blur the world behind menus", true));
		Motion.setReducedFlag(new Motion.Flag() {
			@Override
			public boolean isOn() {
				return reduceMotion.isOn();
			}
		});
	}

	/** Blur the world behind Swoop's in-game menus (see {@link Blur}). */
	public static boolean blur() {
		return MODULE.blur.isOn();
	}

	public static void register(Modules modules) {
		modules.register(MODULE);
	}
}
