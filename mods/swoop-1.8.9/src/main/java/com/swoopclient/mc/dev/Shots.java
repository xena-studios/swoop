package com.swoopclient.mc.dev;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.util.ScreenshotUtils;
import net.minecraft.world.level.LevelGeneratorType;
import net.minecraft.world.level.LevelInfo;

/** Development only: what the dev drivers need that differs between Minecraft versions. */
public final class Shots {
	private Shots() {
	}

	/** Saves the current frame to screenshots/<file>. */
	public static void save(MinecraftClient c, String file) {
		//? if >=1.9 {
		/*ScreenshotUtils.method_12154(c.runDirectory, file, c.width, c.height, c.getFramebuffer());
		*///?} else {
		ScreenshotUtils.saveScreenshot(c.runDirectory, file, c.width, c.height, c.getFramebuffer());
		//?}
	}

	public static void clearChat(MinecraftClient c) {
		//? if >=1.11 {
		/*c.inGameHud.getChatHud().clear(false);
		*///?} else {
		c.inGameHud.getChatHud().clear();
		//?}
	}

	/** Hides the achievement popup (1.8). */
	public static void clearPopups(MinecraftClient c) {
		//? if <1.9 {
		c.notification.reset();
		//?}
	}

	/** Shows every skin layer on a test player. */
	public static void allSkinLayers(net.minecraft.entity.player.PlayerEntity p) {
		// 1.7.10 has no skin layer switches (its skins have the hat alone, always shown).
		//? if >=1.9 {
		/*p.getDataTracker().set(Parts.key(), (byte) 0x7F);
		*///?} else if >=1.8 {
		p.getDataTracker().setProperty(10, (byte) 0x7F);
		//?}
	}

	//? if >=1.9 {
	/*// The skin-parts key is protected; a subclass can name it (never made).
	private abstract static class Parts extends net.minecraft.entity.player.PlayerEntity {
		private Parts() {
			super(null, null);
		}

		static net.minecraft.entity.data.TrackedData<Byte> key() {
			return field_14796;
		}
	}
	*///?}

	/** A singleplayer world: creative unless `survival`. */
	public static LevelInfo world(long seed, boolean survival, boolean structures, LevelGeneratorType type) {
		//? if >=1.10 || <1.8.2 {
		/*return new LevelInfo(seed, survival ? net.minecraft.world.GameMode.SURVIVAL : net.minecraft.world.GameMode.CREATIVE, structures, false, type);
		*///?} else {
		return new LevelInfo(seed, survival ? LevelInfo.GameMode.SURVIVAL : LevelInfo.GameMode.CREATIVE, structures, false, type);
		//?}
	}
}
