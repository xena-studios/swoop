package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.InfoSource;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.waypoints.Waypoints;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ServerData;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.LightLayer;

/** The game's side of the HUD's labelled values. */
final class GameInfo implements InfoSource {
	private static final int SLOTS = 36;

	private static LocalPlayer player() {
		return Mc.client().player;
	}

	private static Inventory inventory() {
		//? if >=1.17 {
		return player().getInventory();
		//?} else {
		/*return player().inventory;
		*///?}
	}

	private static int count(Item item) {
		Inventory inv = inventory();
		int n = 0;
		for (int i = 0; i < inv.getContainerSize(); i++) {
			ItemStack s = inv.getItem(i);
			if (!s.isEmpty() && s.getItem() == item) {
				n += s.getCount();
			}
		}
		return n;
	}

	@Override
	public boolean inWorld() {
		Minecraft client = Mc.client();
		return client.level != null && client.player != null && client.getConnection() != null;
	}

	@Override
	public boolean positionHidden() {
		return Mc.positionHidden();
	}

	@Override
	public double x() {
		return Mc.x(player());
	}

	@Override
	public double z() {
		return Mc.z(player());
	}

	@Override
	public float yaw() {
		return Mc.yaw(player());
	}

	@Override
	public float pitch() {
		//? if >=1.17 {
		return player().getXRot();
		//?} else {
		/*return player().xRot;
		*///?}
	}

	@Override
	public int dimension() {
		return Waypoints.dimension(Mc.client());
	}

	@Override
	public long dayTime() {
		//? if >=26.1 {
		return Mc.client().level.getOverworldClockTime();
		//?} else {
		/*return Mc.client().level.getDayTime();
		*///?}
	}

	@Override
	public int blockLight() {
		//? if >=1.14 {
		return Mc.client().level.getBrightness(LightLayer.BLOCK, Mc.blockPos(player()));
		//?} else {
		/*return Mc.client().level.method_16370(LightLayer.BLOCK, Mc.blockPos(player())); // no Mojang name published
		*///?}
	}

	@Override
	public String server() {
		ServerData server = Mc.client().getCurrentServer();
		return server == null ? null : server.ip;
	}

	@Override
	public int online() {
		return Mc.client().getConnection().getOnlinePlayers().size();
	}

	@Override
	public float saturation() {
		return player().getFoodData().getSaturationLevel();
	}

	@Override
	public int xpNeededForLevel() {
		return player().getXpNeededForNextLevel();
	}

	@Override
	public float xpProgress() {
		return player().experienceProgress;
	}

	@Override
	public int arrows() {
		return count(Items.ARROW) + count(Items.SPECTRAL_ARROW) + count(Items.TIPPED_ARROW);
	}

	@Override
	public int totems() {
		return count(Items.TOTEM_OF_UNDYING);
	}

	@Override
	public int heldItems() {
		ItemStack held = player().getMainHandItem();
		return held.isEmpty() ? 0 : count(held.getItem());
	}

	@Override
	public int freeSlots() {
		Inventory inv = inventory();
		int free = 0;
		for (int i = 0; i < SLOTS; i++) {
			if (inv.getItem(i).isEmpty()) {
				free++;
			}
		}
		return free;
	}
}
