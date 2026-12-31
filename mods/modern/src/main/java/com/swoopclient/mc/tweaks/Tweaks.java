package com.swoopclient.mc.tweaks;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.ColorSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.common.settings.NumberSetting;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Opts;
import com.swoopclient.mc.platform.Keys;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;

/**
 * PvP and visual tweaks on modern versions, ported from 1.8.9 where they still make sense.
 * Everything here changes only what the player sees or how their own keys behave; nothing gives
 * information or control a vanilla player can't have. All off by default.
 * <p>
 * Left to other mods or to vanilla: zoom goes to Zoomify / Ok Zoomer when installed
 * ({@link com.swoopclient.mc.core.Integrations}); toggle sprint and sneak drive vanilla's own
 * "Sprint: Toggle" and "Sneak: Toggle" options (one setting, two places to change it); hitboxes
 * are vanilla's (F3+B), coloured by type; 1.7 animations aren't ported (modern combat differs).
 * Nothing here overlaps Sodium-family performance mods.
 */
public final class Tweaks {
	private Tweaks() {
	}

	public static Module toggleSprint;
	public static BoolSetting sprintEnabled;
	public static BoolSetting sneakEnabled;

	public static Module zoom;
	public static NumberSetting zoomFactor;
	public static BoolSetting zoomScroll;
	public static BoolSetting zoomSmooth;
	public static NumberSetting zoomSensitivity;
	public static final KeyMapping ZOOM_KEY = Mc.key("Zoom", Keys.C);

	public static Module crosshair;
	public static EnumSetting crossStyle;
	public static NumberSetting crossSize;
	public static NumberSetting crossGap;
	public static NumberSetting crossThickness;
	public static ColorSetting crossColor;
	public static BoolSetting crossDot;
	public static BoolSetting crossOutline;
	public static ColorSetting crossOutlineColor;

	public static Module hitColor;
	public static ColorSetting hitColorValue;

	public static Module hitboxes;
	public static ColorSetting hbPlayer;
	public static ColorSetting hbMob;
	public static ColorSetting hbItem;
	public static ColorSetting hbProjectile;
	public static ColorSetting hbOther;
	public static BoolSetting hbLook;
	public static BoolSetting hbEyes;

	public static Module lowFire;
	public static NumberSetting fireHeight;
	public static NumberSetting fireOpacity;

	public static Module particles;
	public static NumberSetting critMultiplier;
	public static NumberSetting sharpMultiplier;
	public static BoolSetting alwaysCrits;
	public static BoolSetting alwaysSharpness;

	public static Module clearWater;
	public static BoolSetting removeOverlay;
	public static BoolSetting removeWaterFog;

	public static Module noFog;

	public static Module fullbright;
	public static NumberSetting brightness;

	public static Module itemModel;
	public static NumberSetting itemScale;
	public static NumberSetting itemX;
	public static NumberSetting itemY;
	public static NumberSetting itemZ;

	/** Development only: zoom without the key, and set hitboxes from a walk. */
	public static boolean devForceZoom;

	private static double zoomTarget = 1;
	private static double zoomCurrent = 1;
	private static long lastZoomNanos;
	private static double scrolledFactor = -1;
	private static Boolean lastVanillaSprint;
	private static Boolean lastVanillaSneak;
	private static Boolean lastHitboxes;
	/** A crit was shown for the current attack (so "on every hit" doesn't add a second). */
	private static boolean critShown;
	private static boolean magicShown;

	/**
	 * A module this version can't do (1.14: no vanilla Sprint/Sneak toggles, no overlay texture
	 * for the hurt tint) is made but not registered: it never shows in the settings, stays off,
	 * and the player's saved choice is kept for versions that have it.
	 */
	public static <M extends Module> M onThisVersion(Modules modules, boolean supported, M module) {
		if (supported) {
			return modules.register(module);
		}
		module.setUserEnabled(false);
		return module;
	}

	public static void register(Modules modules) {
		toggleSprint = modules.register(new Module("togglesprint", "Toggle Sprint", Category.PVP, false)
				.describe("Tap sprint or sneak to keep it on, using Minecraft's own toggles."));
		sprintEnabled = toggleSprint.add(new BoolSetting("sprint", "Toggle sprint", true));
		sneakEnabled = toggleSprint.add(new BoolSetting("sneak", "Toggle sneak", false));

		zoom = modules.register(new Module("zoom", "Zoom", Category.PVP, false)
				.describe("Hold the Zoom key (C) to zoom in. Scroll to adjust."));
		zoomFactor = zoom.add(new NumberSetting("factor", "Zoom", 4, 1.5, 10, 0.5).suffix("x"));
		zoomScroll = zoom.add(new BoolSetting("scroll", "Scroll to adjust", true));
		zoomSmooth = zoom.add(new BoolSetting("smooth", "Smooth", true));
		zoomSensitivity = zoom.add(new NumberSetting("sensitivity", "Mouse while zoomed", 50, 10, 100, 5).suffix("%"));

		crosshair = modules.register(new Module("crosshair", "Crosshair", Category.PVP, false)
				.describe("Draw your own crosshair."));
		crossStyle = crosshair.add(new EnumSetting("style", "Style", "cross",
				new String[] {"cross", "t", "circle", "square", "dot"},
				new String[] {"Cross", "T", "Circle", "Square", "Dot only"}));
		crossSize = crosshair.add(new NumberSetting("size", "Size", 5, 1, 20, 1).suffix("px"));
		crossGap = crosshair.add(new NumberSetting("gap", "Gap", 2, 0, 10, 1).suffix("px"));
		crossThickness = crosshair.add(new NumberSetting("thickness", "Thickness", 2, 1, 6, 1).suffix("px"));
		crossColor = crosshair.add(new ColorSetting("color", "Colour", 0xFFFFFFFF, true));
		crossDot = crosshair.add(new BoolSetting("dot", "Centre dot", false));
		crossOutline = crosshair.add(new BoolSetting("outline", "Outline", true));
		crossOutlineColor = crosshair.add(new ColorSetting("outlineColor", "Outline colour", 0xC0000000, true));

		hitColor = onThisVersion(modules, HitColour.SUPPORTED, new Module("hitcolor", "Hit Colour", Category.PVP, false)
				.describe("The tint on players and mobs when they get hit."));
		hitColorValue = hitColor.add(new ColorSetting("color", "Colour", 0x4DFF0000, true));

		hitboxes = modules.register(new Module("hitboxes", "Hitboxes", Category.PVP, false)
				.describe("Minecraft's hitboxes (F3 + B), coloured by type."));
		hbPlayer = hitboxes.add(new ColorSetting("player", "Players", 0xFFFFFFFF, true));
		hbMob = hitboxes.add(new ColorSetting("mob", "Mobs", 0xFFFF5555, true));
		hbItem = hitboxes.add(new ColorSetting("item", "Items", 0xFF55FFFF, true));
		hbProjectile = hitboxes.add(new ColorSetting("projectile", "Projectiles", 0xFFFFFF55, true));
		hbOther = hitboxes.add(new ColorSetting("other", "Everything else", 0x80FFFFFF, true));
		hbLook = hitboxes.add(new BoolSetting("look", "Look direction", true));
		hbEyes = hitboxes.add(new BoolSetting("eyes", "Eye height", false));

		lowFire = modules.register(new Module("lowfire", "Low Fire", Category.VISUAL, false)
				.describe("Lower and fade the fire overlay when you're burning."));
		fireHeight = lowFire.add(new NumberSetting("height", "Lower by", 30, 0, 60, 5).suffix("%"));
		fireOpacity = lowFire.add(new NumberSetting("opacity", "Opacity", 70, 10, 100, 5).suffix("%"));

		particles = modules.register(new Module("particles", "Hit Particles", Category.VISUAL, false)
				.describe("More, fewer or no crit and sharpness particles."));
		critMultiplier = particles.add(new NumberSetting("crits", "Crit particles", 1, 0, 10, 1).suffix("x"));
		sharpMultiplier = particles.add(new NumberSetting("sharpness", "Sharpness particles", 1, 0, 10, 1).suffix("x"));
		alwaysCrits = particles.add(new BoolSetting("alwaysCrits", "Crit particles on every hit", false));
		alwaysSharpness = particles.add(new BoolSetting("alwaysSharpness", "Sharpness particles on every hit", false));

		clearWater = modules.register(new Module("clearwater", "Clear Water", Category.VISUAL, false)
				.describe("Less underwater fog and no water overlay."));
		removeOverlay = clearWater.add(new BoolSetting("overlay", "Remove underwater overlay", true));
		removeWaterFog = clearWater.add(new BoolSetting("fog", "Thinner underwater fog", true));

		noFog = modules.register(new Module("nofog", "No Fog", Category.VISUAL, false)
				.describe("Removes distance fog. Blindness and lava still fog your view."));

		fullbright = modules.register(new Module("fullbright", "Fullbright", Category.VISUAL, false)
				.describe("See in the dark."));
		brightness = fullbright.add(new NumberSetting("brightness", "Brightness", 100, 10, 100, 5).suffix("%"));

		itemModel = modules.register(new Module("itemmodel", "Held Item", Category.VISUAL, false)
				.describe("Size and position of the item in your hand."));
		itemScale = itemModel.add(new NumberSetting("scale", "Size", 100, 30, 150, 5).suffix("%"));
		itemX = itemModel.add(new NumberSetting("x", "Left / right", 0, -100, 100, 5));
		itemY = itemModel.add(new NumberSetting("y", "Down / up", 0, -100, 100, 5));
		itemZ = itemModel.add(new NumberSetting("z", "Closer / further", 0, -100, 100, 5));

		SwoopCore.addKey(ZOOM_KEY);
	}

	/** Every client tick. */
	public static void tick(Minecraft client) {
		if (Opts.hasToggles()) {
			syncToggles(client.options);
		} else {
			legacyToggles(client);
		}
		syncHitboxes(client);
		if (HitColour.SUPPORTED) {
			HitColour.apply();
		}
		boolean inGame = client.player != null && Mc.screen() == null;
		boolean zooming = zoom.isActive() && inGame && (devForceZoom || ZOOM_KEY.isDown());
		if (!zooming) {
			scrolledFactor = -1;
		}
		zoomTarget = zooming ? (scrolledFactor > 0 ? scrolledFactor : zoomFactor.get()) : 1;
	}

	// ---- toggle sprint and sneak: vanilla's own toggles ----

	private static void syncToggles(Options o) {
		boolean vs = Opts.toggleSprint();
		boolean vc = Opts.toggleCrouch();
		if (lastVanillaSprint == null && !toggleSprint.isUserEnabled() && (vs || vc)) {
			adopt(vs, vc); // the player already uses vanilla's toggles: Swoop shows them as on
		} else if (lastVanillaSprint != null && (vs != lastVanillaSprint || vc != lastVanillaSneak)) {
			adopt(vs, vc); // changed in Controls
		} else {
			boolean ds = toggleSprint.isActive() && sprintEnabled.isOn();
			boolean dc = toggleSprint.isActive() && sneakEnabled.isOn();
			if (ds != vs || dc != vc) {
				Opts.setToggles(ds, dc);
				// Lets go of a key vanilla's toggle was holding (a server just turned the module off).
				//? if >=1.15 {
				if (vs && !ds) {
					o.keySprint.setDown(false);
				}
				if (vc && !dc) {
					o.keyShift.setDown(false);
				}
				//?}
				o.save();
				vs = ds;
				vc = dc;
			}
		}
		lastVanillaSprint = vs;
		lastVanillaSneak = vc;
	}

	// ---- 1.14: no vanilla toggles, so Swoop holds the keys itself ----

	private static boolean heldSprint;
	private static boolean heldSneak;

	/** 1.14: a tap of Sprint or Sneak turns holding it on or off (KeyHoldMixin keeps it down). */
	private static void legacyToggles(Minecraft client) {
		boolean on = toggleSprint.isActive() && client.player != null;
		//? if <1.15 {
		/*heldSprint = legacyStep(client.options.keySprint, on && sprintEnabled.isOn(), heldSprint);
		heldSneak = legacyStep(client.options.keySneak, on && sneakEnabled.isOn(), heldSneak);
		*///?}
	}

	private static boolean legacyStep(net.minecraft.client.KeyMapping key, boolean enabled, boolean held) {
		boolean pressed = false;
		if (enabled) {
			while (key.consumeClick()) {
				pressed = true;
			}
		}
		return enabled && (pressed ? !held : held);
	}

	/** 1.14: whether Toggle Sprint holds this key down now. */
	public static boolean holds(net.minecraft.client.KeyMapping key) {
		Minecraft client = Minecraft.getInstance();
		if (client == null || client.options == null || Mc.screen() != null) {
			return false;
		}
		//? if <1.15 {
		/*return (heldSprint && key == client.options.keySprint) || (heldSneak && key == client.options.keySneak);
		*///?} else {
		return false;
		//?}
	}

	private static void adopt(boolean sprint, boolean sneak) {
		sprintEnabled.set(sprint);
		sneakEnabled.set(sneak);
		toggleSprint.setUserEnabled(sprint || sneak);
		SwoopCore.saveConfig();
	}

	/** "Sprinting (toggled)"-style status, or null. */
	public static String status(Minecraft client) {
		if (!toggleSprint.isActive() || client.player == null) {
			return null;
		}
		//? if >=1.15 {
		boolean sneaking = client.options.keyShift.isDown();
		//?} else {
		/*boolean sneaking = client.options.keySneak.isDown();
		*///?}
		if (sneakEnabled.isOn() && sneaking) {
			return "Sneaking (toggled)";
		}
		if (sprintEnabled.isOn() && client.options.keySprint.isDown()) {
			return client.player.isSprinting() ? "Sprinting (toggled)" : "Sprint toggled";
		}
		return null;
	}

	// ---- hitboxes: vanilla's, switched with the module ----

	private static void syncHitboxes(Minecraft client) {
		boolean want = hitboxes.isActive();
		if (lastHitboxes == null || lastHitboxes != want) {
			if (lastHitboxes != null || want) {
				Hitboxes.setVanilla(client, want);
			}
			lastHitboxes = want;
		}
	}

	// ---- zoom ----

	public static boolean isZooming() {
		return zoomTarget > 1.0001 || zoomCurrent > 1.0001;
	}

	/** The divisor to apply to the field of view this frame (eased toward the target). */
	public static double zoomDivisor() {
		long now = System.nanoTime();
		double dt = lastZoomNanos == 0 ? 0 : Math.min(0.1, (now - lastZoomNanos) / 1e9);
		lastZoomNanos = now;
		if (!zoomSmooth.isOn()) {
			zoomCurrent = zoomTarget;
		} else {
			double k = 1 - Math.exp(-dt * 15);
			zoomCurrent += (zoomTarget - zoomCurrent) * k;
			if (Math.abs(zoomCurrent - zoomTarget) < 0.001) {
				zoomCurrent = zoomTarget;
			}
		}
		return zoomCurrent;
	}

	/** Scroll while zooming: returns true if the scroll was used for zoom. */
	public static boolean onScroll(double amount) {
		if (zoomTarget <= 1 || !zoomScroll.isOn() || amount == 0) {
			return false;
		}
		double f = scrolledFactor > 0 ? scrolledFactor : zoomFactor.get();
		f *= amount > 0 ? 1.25 : 0.8;
		scrolledFactor = Math.max(1.5, Math.min(50, f));
		return true;
	}

	/** Scale for mouse turning while zoomed: slower in proportion to the zoom. */
	public static double turnScale() {
		if (!isZooming()) {
			return 1;
		}
		return (zoomSensitivity.get() / 100.0) / zoomCurrent;
	}

	// ---- particles ----

	/** How many crit (or sharpness) bursts to show for one; 1 when the module is off. */
	public static int particleCount(boolean magic) {
		if (!particles.isActive()) {
			return 1;
		}
		return (int) Math.round((magic ? sharpMultiplier : critMultiplier).get());
	}

	public static void shown(boolean magic) {
		if (magic) {
			magicShown = true;
		} else {
			critShown = true;
		}
	}

	/** Before the player's attack: nothing shown yet. */
	public static void beforeAttack() {
		critShown = false;
		magicShown = false;
	}

	public static boolean wantsCrit() {
		return particles.isActive() && alwaysCrits.isOn() && !critShown;
	}

	public static boolean wantsMagic() {
		return particles.isActive() && alwaysSharpness.isOn() && !magicShown;
	}

	// ---- fullbright, held item ----

	/** The gamma to light the world with, or -1 to leave vanilla's. */
	public static double fullbrightGamma() {
		return fullbright.isActive() ? brightness.get() / 100.0 * 15.0 : -1;
	}

	public static float fireOffset() {
		return lowFire.isActive() ? (float) (fireHeight.get() / 100.0) : 0;
	}

	public static float fireAlpha() {
		return lowFire.isActive() ? (float) (fireOpacity.get() / 100.0) : 1;
	}
}
