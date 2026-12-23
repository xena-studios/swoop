package com.swoopclient.mc.tweaks;

import com.swoopclient.common.Brand;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.ColorSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.common.settings.KeySetting;
import com.swoopclient.common.settings.NumberSetting;
import net.minecraft.client.MinecraftClient;
import org.lwjgl.input.Keyboard;
import org.lwjgl.input.Mouse;

/**
 * PvP and visual tweaks. Everything here changes only what the player sees or how their own
 * keys behave; nothing gives information or control a vanilla player can't have.
 * All modules are off by default: players opt in.
 */
public final class Tweaks {
	private Tweaks() {
	}

	// ---- PvP ----

	public static Module toggleSprint;
	public static BoolSetting sprintEnabled;
	public static BoolSetting sneakEnabled;
	public static BoolSetting showStatus;

	public static Module zoom;
	public static KeySetting zoomKey;
	public static NumberSetting zoomFactor;
	public static BoolSetting zoomScroll;
	public static BoolSetting zoomSmooth;
	public static NumberSetting zoomSensitivity;

	public static Module crosshair;
	public static EnumSetting crossStyle;
	public static NumberSetting crossSize;
	public static NumberSetting crossGap;
	public static NumberSetting crossThickness;
	public static ColorSetting crossColor;
	public static BoolSetting crossDot;
	public static BoolSetting crossOutline;
	public static ColorSetting crossOutlineColor;

	public static Module oldAnimations;
	public static BoolSetting oldBlockhit;
	public static BoolSetting oldEatBow;
	public static BoolSetting oldArmorTint;
	public static BoolSetting oldRod;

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
	public static NumberSetting hbWidth;

	// ---- Visual ----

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

	/** Toggle states, flipped by tapping the sprint and sneak keys. */
	private static boolean sprintToggled;
	private static boolean sneakToggled;
	private static boolean sprintWasDown;
	private static boolean sneakWasDown;

	/** Development only ({@link com.swoopclient.mc.dev.TweaksDevShots}): zoom without a key. */
	public static boolean devForceZoom;

	/** Development only ({@link com.swoopclient.mc.dev.TweaksDevShots}): set the toggle states directly. */
	public static void devSetToggles(boolean sprint, boolean sneak) {
		sprintToggled = sprint;
		sneakToggled = sneak;
	}

	/** Current and target zoom divisor (1 = no zoom). */
	private static double zoomTarget = 1;
	private static double zoomCurrent = 1;
	private static long lastZoomNanos;
	/** Scroll-adjusted factor while the key is held; reset to the setting on release. */
	private static double scrolledFactor = -1;

	public static void register(Modules modules) {
		toggleSprint = modules.register(new Module("togglesprint", "Toggle Sprint", Category.PVP, false)
				.describe("Tap sprint or sneak to keep it on.").notServerBlockable());
		sprintEnabled = toggleSprint.add(new BoolSetting("sprint", "Toggle sprint", true));
		sneakEnabled = toggleSprint.add(new BoolSetting("sneak", "Toggle sneak", false));
		showStatus = toggleSprint.add(new BoolSetting("status", "Show status on screen", true));

		zoom = modules.register(new Module("zoom", "Zoom", Category.PVP, false)
				.describe("Hold a key to zoom in. Scroll to adjust."));
		zoomKey = zoom.add(new KeySetting("key", "Zoom key", Keyboard.KEY_C)); // a mouse button works too
		zoomFactor = zoom.add(new NumberSetting("factor", "Zoom", 4, 1.5, 10, 0.5).suffix("x"));
		zoomScroll = zoom.add(new BoolSetting("scroll", "Scroll to adjust", true));
		zoomSmooth = zoom.add(new BoolSetting("smooth", "Smooth", true));
		zoomSensitivity = zoom.add(new NumberSetting("sensitivity", "Mouse while zoomed", 50, 10, 100, 5).suffix("%"));
		if (OptiFine.PRESENT) {
			zoom.setProvidedBy("OptiFine"); // OptiFine has its own zoom, on the same key
		}

		crosshair = modules.register(new Module("crosshair", "Crosshair", Category.PVP, false)
				.describe("Draw your own crosshair.").notServerBlockable());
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

		// 1.7's animations: on 1.8 through 1.8's held-item renderer, from 1.9 through 1.9's
		// (TweaksOld*Mixin), where blockhitting shows on the sword while an off-hand shield blocks.
		//? if >=1.9 {
		/*oldAnimations = modules.register(new Module("oldanimations", "1.7 Animations", Category.PVP, false)
				.describe("Blockhitting (shown on the sword while a shield blocks), red armour when hit and the old rod, like 1.7.")
				.notServerBlockable());
		*///?} else if >=1.8 {
		oldAnimations = modules.register(new Module("oldanimations", "1.7 Animations", Category.PVP, false)
				.describe("Blockhitting, red armour when hit and the old rod, like 1.7.")
				.notServerBlockable());
		//?}
		//? if >=1.8 {
		oldBlockhit = oldAnimations.add(new BoolSetting("blockhit", "Blockhitting", true));
		oldEatBow = oldAnimations.add(new BoolSetting("eatbow", "Swing while eating or using a bow", true));
		oldArmorTint = oldAnimations.add(new BoolSetting("armor", "Armour turns red when hit", true));
		oldRod = oldAnimations.add(new BoolSetting("rod", "Fishing rod held like 1.7", true));
		//?}

		hitColor = modules.register(new Module("hitcolor", "Hit Colour", Category.PVP, false)
				.describe("The tint on players and mobs when they get hit.").notServerBlockable());
		hitColorValue = hitColor.add(new ColorSetting("color", "Colour", 0x4DFF0000, true));

		hitboxes = modules.register(new Module("hitboxes", "Hitboxes", Category.PVP, false)
				.describe("Show entity hitboxes, coloured by type."));
		hbPlayer = hitboxes.add(new ColorSetting("player", "Players", 0xFFFFFFFF, true));
		hbMob = hitboxes.add(new ColorSetting("mob", "Mobs", 0xFFFF5555, true));
		hbItem = hitboxes.add(new ColorSetting("item", "Items", 0xFF55FFFF, true));
		hbProjectile = hitboxes.add(new ColorSetting("projectile", "Projectiles", 0xFFFFFF55, true));
		hbOther = hitboxes.add(new ColorSetting("other", "Everything else", 0x80FFFFFF, true));
		hbLook = hitboxes.add(new BoolSetting("look", "Look direction", true));
		hbEyes = hitboxes.add(new BoolSetting("eyes", "Eye height", false));
		hbWidth = hitboxes.add(new NumberSetting("width", "Line width", 2, 1, 5, 0.5).suffix("px"));

		lowFire = modules.register(new Module("lowfire", "Low Fire", Category.VISUAL, false)
				.describe("Lower and fade the fire overlay when you're burning.").notServerBlockable());
		fireHeight = lowFire.add(new NumberSetting("height", "Lower by", 30, 0, 60, 5).suffix("%"));
		fireOpacity = lowFire.add(new NumberSetting("opacity", "Opacity", 70, 10, 100, 5).suffix("%"));

		particles = modules.register(new Module("particles", "Hit Particles", Category.VISUAL, false)
				.describe("More, fewer or no crit and sharpness particles.").notServerBlockable());
		critMultiplier = particles.add(new NumberSetting("crits", "Crit particles", 1, 0, 10, 1).suffix("x"));
		sharpMultiplier = particles.add(new NumberSetting("sharpness", "Sharpness particles", 1, 0, 10, 1).suffix("x"));
		alwaysCrits = particles.add(new BoolSetting("alwaysCrits", "Crit particles on every hit", false));
		alwaysSharpness = particles.add(new BoolSetting("alwaysSharpness", "Sharpness particles on every hit", false));

		clearWater = modules.register(new Module("clearwater", "Clear Water", Category.VISUAL, false)
				.describe("Less underwater fog and no water overlay.").notServerBlockable());
		removeOverlay = clearWater.add(new BoolSetting("overlay", "Remove underwater overlay", true));
		removeWaterFog = clearWater.add(new BoolSetting("fog", "Thinner underwater fog", true));

		noFog = modules.register(new Module("nofog", "No Fog", Category.VISUAL, false)
				.describe("Removes distance fog. Blindness and lava still fog your view.").notServerBlockable());

		fullbright = modules.register(new Module("fullbright", "Fullbright", Category.VISUAL, false)
				.describe("See in the dark."));
		brightness = fullbright.add(new NumberSetting("brightness", "Brightness", 100, 10, 100, 5).suffix("%"));

		itemModel = modules.register(new Module("itemmodel", "Held Item", Category.VISUAL, false)
				.describe("Size and position of the item in your hand.").notServerBlockable());
		itemScale = itemModel.add(new NumberSetting("scale", "Size", 100, 30, 150, 5).suffix("%"));
		itemX = itemModel.add(new NumberSetting("x", "Left / right", 0, -100, 100, 5));
		itemY = itemModel.add(new NumberSetting("y", "Down / up", 0, -100, 100, 5));
		itemZ = itemModel.add(new NumberSetting("z", "Closer / further", 0, -100, 100, 5));
	}

	/** Every client tick. */
	public static void tick(MinecraftClient client) {
		boolean inGame = client.player != null && client.currentScreen == null;

		boolean sprintDown = inGame && client.options.sprintKey.isPressed();
		boolean sneakDown = inGame && client.options.sneakKey.isPressed();
		if (toggleSprint.isActive()) {
			if (sprintDown && !sprintWasDown) {
				sprintToggled = !sprintToggled;
			}
			if (sneakDown && !sneakWasDown && sneakEnabled.isOn()) {
				sneakToggled = !sneakToggled;
			}
		} else {
			sprintToggled = false;
			sneakToggled = false;
		}
		if (!sneakEnabled.isOn()) {
			sneakToggled = false;
		}
		sprintWasDown = sprintDown;
		sneakWasDown = sneakDown;

		// 1.7 blockhitting: holding attack while blocking keeps swinging (visual only; 1.8 drops the clicks).
		if (inGame && swingWhileUsing() && com.swoopclient.mc.core.Mc.usingItem(client.player)
				&& client.options.attackKey.isPressed()) {
			visualSwing(client.player);
		}

		boolean zooming = zoom.isActive() && inGame
				&& (devForceZoom || zoomKey.isBound() && isDown(zoomKey.keyCode()));
		if (!zooming) {
			scrolledFactor = -1;
		}
		zoomTarget = zooming ? (scrolledFactor > 0 ? scrolledFactor : zoomFactor.get()) : 1;
	}

	/**
	 * Whether a key is held, in the game's own key codes: keyboard keys are LWJGL key codes, and
	 * mouse buttons are negative (button {@code b} is {@code b - 100}), as vanilla's key bindings
	 * store them: -100 left, -99 right, -98 middle, -97 and -96 the side buttons.
	 */
	public static boolean isDown(int code) {
		if (code < 0) {
			int button = code + 100;
			return button >= 0 && button < MOUSE_BUTTONS.length
					&& (MOUSE_BUTTONS[button] || Mouse.isCreated() && Mouse.isButtonDown(button));
		}
		return code > 0 && code < Keyboard.KEYBOARD_SIZE && Keyboard.isKeyDown(code);
	}

	/** Mouse buttons held, from the game's own button events (see TweaksKeyBindingMixin). */
	private static final boolean[] MOUSE_BUTTONS = new boolean[16];

	/** Every key or button event the game passes to its key bindings. */
	public static void onKeyEvent(int code, boolean pressed) {
		int button = code + 100;
		if (button >= 0 && button < MOUSE_BUTTONS.length) {
			MOUSE_BUTTONS[button] = pressed;
		}
	}

	/** The game let go of every key (the window lost focus, a screen opened). */
	public static void releaseMouseButtons() {
		java.util.Arrays.fill(MOUSE_BUTTONS, false);
	}

	/** Development only; does nothing unless SWOOP_TWEAKS_AUTOSHOT or SWOOP_POLISH_SHOTS is set. */
	public static void devShots(MinecraftClient client) {
		if (com.swoopclient.mc.core.BuildFlags.DEV) {
			com.swoopclient.mc.dev.TweaksDevShots.tick(client);
			com.swoopclient.mc.dev.PolishDevShots.tick(client);
		}
	}

	/** Whether this held item is a fishing rod (or carrot on a stick) to hold the 1.7 way. */
	public static boolean oldRod(net.minecraft.item.ItemStack stack) {
		return stack != null && oldAnimations != null && oldAnimations.isActive() && oldRod.isOn()
				&& stack.getItem().shouldRotate();
	}

	/**
	 * Start the arm swing animation on this client only: the same rule as {@code LivingEntity#swingHand}
	 * (restart once half done), but no packet, so the server sees nothing new.
	 */
	public static void visualSwing(net.minecraft.entity.LivingEntity entity) {
		// 6 ticks is the swing length without Haste or Mining Fatigue.
		if (!entity.handSwinging || entity.handSwingTicks >= 3 || entity.handSwingTicks < 0) {
			entity.handSwingTicks = -1;
			entity.handSwinging = true;
			//? if >=1.9 {
			/*entity.mainHand = net.minecraft.util.Hand.MAIN_HAND; // the sword arm swings, not the shield's
			*///?}
		}
	}

	public static boolean oldAnimationsOn() {
		return oldAnimations != null && oldAnimations.isActive();
	}

	//? if >=1.9 {
	/*// 1.9+: blocking with an off-hand shield while holding a sword, shown as 1.7 blockhitting.
	public static boolean swordBlocking(net.minecraft.entity.LivingEntity e) {
		if (!oldBlockhit.isOn() || !e.method_13061() || e.method_13062() != net.minecraft.util.Hand.OFF_HAND) {
			return false;
		}
		net.minecraft.item.ItemStack using = e.method_13064();
		net.minecraft.item.ItemStack main = e.getMainHandStack();
		return !com.swoopclient.mc.core.Mc.empty(using) && using.getUseAction() == net.minecraft.util.UseAction.BLOCK
				&& !com.swoopclient.mc.core.Mc.empty(main) && main.getItem() instanceof net.minecraft.item.SwordItem;
	}
	*///?}

	/** Whether an attack click while using an item should still swing the arm (1.7 blockhitting). */
	public static boolean swingWhileUsing() {
		return oldAnimations != null && oldAnimations.isActive() && oldBlockhit.isOn();
	}

	// ---- queried by mixins ----

	public static boolean sprintHeld() {
		return toggleSprint.isActive() && sprintEnabled.isOn() && sprintToggled;
	}

	public static boolean sneakHeld() {
		return toggleSprint.isActive() && sneakEnabled.isOn() && sneakToggled;
	}

	/** "[Sprinting (Toggled)]"-style status line, or null for none. */
	public static String status(MinecraftClient client) {
		if (!toggleSprint.isActive() || !showStatus.isOn() || client.player == null) {
			return null;
		}
		if (sneakHeld()) {
			return "Sneaking (toggled)";
		}
		if (sprintHeld()) {
			return client.player.isSprinting() ? "Sprinting (toggled)" : "Sprint toggled";
		}
		return null;
	}

	public static int statusColor() {
		return Brand.ACCENT;
	}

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
			// Exponential ease: ~90% of the way in 0.15 s, frame-rate independent.
			double k = 1 - Math.exp(-dt * 15);
			zoomCurrent += (zoomTarget - zoomCurrent) * k;
			if (Math.abs(zoomCurrent - zoomTarget) < 0.001) {
				zoomCurrent = zoomTarget;
			}
		}
		return zoomCurrent;
	}

	/** Scroll while zooming: returns true if the scroll was used for zoom. */
	public static boolean onScroll(int wheel) {
		if (zoomTarget <= 1 || !zoomScroll.isOn()) {
			return false;
		}
		double f = scrolledFactor > 0 ? scrolledFactor : zoomFactor.get();
		f *= wheel > 0 ? 1.25 : 0.8;
		scrolledFactor = Math.max(1.5, Math.min(50, f));
		return true;
	}

	/**
	 * Sensitivity setting to use so the effective mouse speed scales by the zoom: the game cubes
	 * {@code s * 0.6 + 0.2}, so scale that term by the cube root of the factor.
	 */
	public static float zoomedSensitivity(float sensitivity) {
		if (!isZooming()) {
			return sensitivity;
		}
		double scale = (zoomSensitivity.get() / 100.0) / zoomCurrent;
		double term = (sensitivity * 0.6 + 0.2) * Math.cbrt(scale);
		return (float) ((term - 0.2) / 0.6);
	}

	public static float fullbrightGamma(float gamma) {
		return fullbright.isActive() ? (float) (brightness.get() / 100.0 * 15.0) : gamma;
	}

	public static int alpha(int argb) {
		return argb >>> 24;
	}
}
