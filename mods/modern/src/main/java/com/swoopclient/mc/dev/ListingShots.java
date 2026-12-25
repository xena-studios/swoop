package com.swoopclient.mc.dev;

import com.swoopclient.common.Category;
import com.swoopclient.common.UiTheme;
import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointStore;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.cosmetics.Cosmetics;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.hud.HudEditorScreen;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.tweaks.Tweaks;
import com.swoopclient.mc.waypoints.Waypoints;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.gui.screens.inventory.InventoryScreen;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=listing:host:port}, opped, on a server with a normal
 * generated world): the screenshots for Swoop's pages on Modrinth and elsewhere (docs/mod-modern.md).
 * {@code SWOOP_LISTING_AT="x z yaw pitch"} is where to stand, on the ground; the world and the light are the
 * server's. On a server whose Swoop Beacon turns modules off, it shows that and a notice instead. Wear cosmetics with SWOOP_TEST_COSMETICS.
 */
final class ListingShots {
	private final String server;
	private final String[] at = (System.getenv("SWOOP_LISTING_AT") == null ? "0 0 0 10"
			: System.getenv("SWOOP_LISTING_AT")).split(" ");
	private int step;
	private int sub;

	ListingShots(String server) {
		this.server = server;
	}

	private float yaw() {
		return Float.parseFloat(at[2]);
	}

	private float pitch() {
		return Float.parseFloat(at[3]);
	}

	private void stand(Minecraft client) {
		if (client.player != null) {
			Mc.setRotation(client.player, yaw(), pitch());
		}
	}

	private static void give(String slot, String item) {
		//? if >=1.17 {
		Mc.command("item replace entity @s " + slot + " with " + item);
		//?} else {
		/*Mc.command("replaceitem entity @s " + slot + " " + item);
		*///?}
	}

	private static SwoopSettingsScreen panel() {
		if (!(Mc.screen() instanceof SwoopSettingsScreen)) {
			Mc.setScreen(new SwoopSettingsScreen(null));
		}
		return (SwoopSettingsScreen) Mc.screen();
	}

	/** Waits this many calls (8 ticks each) before the step goes on. */
	private boolean settle(int calls) {
		if (sub++ < calls) {
			return false;
		}
		sub = 0;
		return true;
	}

	/** "" to go on after a few ticks, a shot name to capture, null when done. */
	String tick(Minecraft client) {
		switch (step) {
			case 0:
				Theme.set(UiTheme.SWOOP);
				Shortcuts.run(new TitleScreen(), new MenuItem("dev", MenuItem.Kind.JOIN_SERVER, server, "Dev", false, false, "server"));
				step++;
				return "";
			case 1:
				if (client.player == null || !settle(12)) {
					return "";
				}
				Mc.setScreen(null);
				Mc.command("gamerule send_command_feedback false");
				Mc.command("gamerule sendCommandFeedback false"); // before 26.x
				Mc.command("weather clear");
				Mc.command("gamemode survival");
				Mc.command("clear @s");
				Mc.command("effect clear @s");
				Mc.command("tp @s " + at[0] + " 200 " + at[1]); // loads the area
				Mc.command("effect give @s slow_falling 20 0 true");
				step = 20;
				return "";
			case 20:
				if (!settle(12)) {
					return "";
				}
				Mc.command("effect clear @s slow_falling");
				Mc.command("execute positioned " + at[0] + " 0 " + at[1] + " positioned over motion_blocking_no_leaves run tp @s ~ ~ ~ "
						+ at[2] + " " + at[3]);
				String[] items = {"diamond_sword", "bow", "diamond_pickaxe", "oak_planks 64", "torch 48", "cooked_beef 32",
						"ender_pearl 16", "golden_apple 8", "water_bucket"};
				for (int i = 0; i < items.length; i++) {
					give("hotbar." + i, items[i]);
				}
				give("armor.head", "diamond_helmet");
				give("armor.chest", "diamond_chestplate");
				give("armor.legs", "diamond_leggings");
				give("armor.feet", "diamond_boots");
				give("inventory.4", "arrow 64");
				give("inventory.12", "iron_ingot 23");
				give("inventory.20", "cobblestone 64");
				Mc.command("effect give @s speed 480 1 true");
				Mc.command("effect give @s strength 90 0 true");
				step = 2;
				return "";
			case 2: // the area loads, and advancement toasts and chat go away
				stand(client);
				if (!settle(25)) {
					return "";
				}
				Mc.clearToasts();
				if (serverTurnedSomethingOff()) { // a server with Swoop Beacon: its pictures instead
					Mc.command("swoop notify @s Welcome | The arena opens in 5 minutes");
					step = 30;
					return "beacon-notice";
				}
				step++;
				return "hud";
			case 30:
				panel().debugSection(SwoopSettingsScreen.Section.MODS);
				panel().debugTab(Category.VISUAL);
				step = 99;
				return "beacon-modules";
			case 3:
				Mc.setScreen(new HudEditorScreen(null));
				step++;
				return "hud-editor";
			case 4:
				panel().debugSection(SwoopSettingsScreen.Section.MODS);
				panel().debugTab(Category.VISUAL);
				step++;
				return "settings";
			case 5:
				panel().debugSection(SwoopSettingsScreen.Section.HUD);
				step++;
				return "settings-hud";
			case 6:
				if (Cosmetics.module != null) {
					panel().debugTab(Category.VISUAL);
					panel().debugOpen(Cosmetics.module);
				}
				step++;
				return "cosmetics-page";
			case 7:
				Mc.setScreen(null);
				Tweaks.devForceZoom = true;
				Tweaks.zoom.setUserEnabled(true);
				step++;
				return "";
			case 8:
				stand(client);
				if (!settle(3)) {
					return "";
				}
				step++;
				return "zoom";
			case 9: {
				Tweaks.devForceZoom = false;
				double r = Math.toRadians(yaw());
				int x = (int) (Mc.x(client.player) - Math.sin(r) * 60);
				int z = (int) (Mc.z(client.player) + Math.cos(r) * 60);
				Waypoint home = WaypointStore.create("Home", x, (int) Mc.y(client.player) + 2, z, 0x7CD992);
				Waypoints.store().put(Waypoints.scope(client), home);
				Waypoints.store().put(Waypoints.scope(client),
						WaypointStore.create("Mine", (int) (x + Math.cos(r) * 35), (int) Mc.y(client.player), (int) (z + Math.sin(r) * 35), 0x6FB7FF));
				step++;
				return "";
			}
			case 10:
				if (!settle(3)) {
					return "";
				}
				step++;
				return "waypoints";
			case 11:
				for (Waypoint w : new java.util.ArrayList<Waypoint>(Waypoints.current(client))) {
					Waypoints.store().remove(Waypoints.scope(client), w.id());
				}
				Mc.setScreen(new InventoryScreen(client.player));
				step++;
				return "inventory";
			case 12:
				Mc.setScreen(null);
				Mc.command("gamemode creative");
				step++;
				return "";
			case 13:
				if (!settle(3)) {
					return "";
				}
				Mc.setScreen(new InventoryScreen(client.player)); // creative opens its own
				step++;
				return "creative";
			case 14:
				Mc.setScreen(null);
				Mc.command("setblock ~ ~2 ~ chest{Items:[{Slot:0b,id:diamond,count:12},{Slot:1b,id:gold_ingot,count:31},"
						+ "{Slot:4b,id:bread,count:16},{Slot:10b,id:emerald,count:7},{Slot:13b,id:oak_log,count:64},{Slot:22b,id:redstone,count:42}]}");
				step++;
				return "";
			case 15:
				if (!settle(3)) {
					return "";
				}
				openChest(client);
				step++;
				return "";
			case 16:
				if (!settle(3)) {
					return "";
				}
				step++;
				return "chest";
			case 17:
				client.player.closeContainer();
				Mc.command("setblock ~ ~2 ~ air");
				give("armor.chest", "air");
				give("armor.head", "air");
				Mc.setHudHidden(true);
				DevShots.camera(client, 1);
				step++;
				return "";
			case 18:
				stand(client);
				if (!settle(5)) {
					return "";
				}
				step++;
				return "cosmetics";
			default:
				Mc.setHudHidden(false);
				DevShots.camera(client, 0);
				return null;
		}
	}

	/** The game's own screenshot (no window frame), as screenshots/listing-&lt;name&gt;.png. */
	static void save(Minecraft client, String name) {
		//? if >=1.21.5 {
		java.io.File file = new java.io.File(client.gameDirectory, "screenshots/listing-" + name + ".png");
		file.getParentFile().mkdirs();
		net.minecraft.client.Screenshot.takeScreenshot(Mc.mainTarget(), img -> {
			try {
				img.writeToFile(file);
			} catch (java.io.IOException e) {
				SwoopCore.LOG.warn("Couldn't save {}", file, e);
			} finally {
				img.close();
			}
		});
		//?}
	}

	private static boolean serverTurnedSomethingOff() {
		for (com.swoopclient.common.Module m : SwoopCore.MODULES.all()) {
			if (m.isBlockedByServer()) {
				return true;
			}
		}
		return false;
	}

	private static void openChest(Minecraft client) {
		//? if >=1.19 {
		net.minecraft.core.BlockPos pos = Mc.blockPos(client.player).above(2);
		client.gameMode.useItemOn(client.player, net.minecraft.world.InteractionHand.MAIN_HAND,
				new net.minecraft.world.phys.BlockHitResult(net.minecraft.world.phys.Vec3.atCenterOf(pos),
						net.minecraft.core.Direction.DOWN, pos, false));
		//?}
	}
}
