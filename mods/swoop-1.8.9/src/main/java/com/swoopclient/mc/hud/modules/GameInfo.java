package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.hud.InfoSource;
import com.swoopclient.mc.core.Mc;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ServerInfo;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.entity.player.PlayerInventory;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.MathHelper;
import net.minecraft.world.LightType;

/** The game's side of the HUD's labelled values. */
final class GameInfo implements InfoSource {
	private static final int SLOTS = 36;

	private static MinecraftClient client() {
		return MinecraftClient.getInstance();
	}

	private static PlayerEntity player() {
		return MinecraftClient.getInstance().player;
	}

	private static int count(Item item) {
		PlayerInventory inv = player().inventory;
		int n = 0;
		for (int i = 0; i < inv.getInvSize(); i++) {
			ItemStack s = inv.getInvStack(i);
			if (!Mc.empty(s) && s.getItem() == item) {
				n += Mc.count(s);
			}
		}
		return n;
	}

	@Override
	public boolean inWorld() {
		return client().world != null && player() != null && client().getNetworkHandler() != null;
	}

	@Override
	public boolean positionHidden() {
		return Mc.positionHidden(client());
	}

	@Override
	public double x() {
		return player().x;
	}

	@Override
	public double z() {
		return player().z;
	}

	@Override
	public float yaw() {
		return player().yaw;
	}

	@Override
	public float pitch() {
		return player().pitch;
	}

	@Override
	public int dimension() {
		return player().dimension;
	}

	@Override
	public long dayTime() {
		return client().world.getTimeOfDay();
	}

	@Override
	public int blockLight() {
		PlayerEntity p = player();
		// The feet: on 1.7.10 the player's own y is at the eyes.
		int x = MathHelper.floor(p.x);
		int y = MathHelper.floor(Mc.box(p).minY);
		int z = MathHelper.floor(p.z);
		//? if <1.8 {
		/*return client().world.method_3667(LightType.BLOCK, x, y, z);
		*///?} else {
		return client().world.getLightAtPos(LightType.BLOCK, new BlockPos(x, y, z));
		//?}
	}

	@Override
	public String server() {
		ServerInfo server = client().getServer() != null ? null : client().getCurrentServerEntry();
		return server == null ? null : server.address;
	}

	@Override
	public int online() {
		//? if <1.8 {
		/*return client().getNetworkHandler().field_7911.size();
		*///?} else {
		return client().getNetworkHandler().getPlayerList().size();
		//?}
	}

	@Override
	public float saturation() {
		return player().getHungerManager().getSaturationLevel();
	}

	@Override
	public int xpNeededForLevel() {
		return player().getNextLevelExperience();
	}

	@Override
	public float xpProgress() {
		return player().experienceProgress;
	}

	@Override
	public int arrows() {
		//? if >=1.9 {
		/*return count(Items.ARROW) + count(Items.SPECTRAL_ARROW) + count(Items.TIPPED_ARROW);
		*///?} else {
		return count(Items.ARROW);
		//?}
	}

	@Override
	public int totems() {
		//? if >=1.11 {
		/*return count(Items.TOTEM_OF_UNDYING);
		*///?} else {
		return 0; // no totems yet: the element isn't registered (Hud)
		//?}
	}

	@Override
	public int heldItems() {
		ItemStack held = player().getMainHandStack();
		return Mc.empty(held) ? 0 : count(held.getItem());
	}

	@Override
	public int freeSlots() {
		PlayerInventory inv = player().inventory;
		int free = 0;
		for (int i = 0; i < SLOTS; i++) {
			if (Mc.empty(inv.getInvStack(i))) {
				free++;
			}
		}
		return free;
	}
}
