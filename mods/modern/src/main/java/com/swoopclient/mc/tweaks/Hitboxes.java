package com.swoopclient.mc.tweaks;

import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.projectile.Projectile;

/** Hitboxes: vanilla's own (F3 + B), switched by the module and coloured by entity type. */
public final class Hitboxes {
	/** The entity whose box vanilla is drawing now (set by the hitbox hooks). */
	public static Entity drawing;

	private Hitboxes() {
	}

	/** Turn vanilla's hitbox display on or off. */
	static void setVanilla(Minecraft client, boolean on) {
		//? if >=1.21.9 {
		client.debugEntries.setStatus(net.minecraft.client.gui.components.debug.DebugScreenEntries.ENTITY_HITBOXES,
				on ? net.minecraft.client.gui.components.debug.DebugScreenEntryStatus.ALWAYS_ON
						: net.minecraft.client.gui.components.debug.DebugScreenEntryStatus.NEVER);
		//?} else {
		/*client.getEntityRenderDispatcher().setRenderHitBoxes(on);
		*///?}
	}

	/** The colour for the box of the entity being drawn, or {@code vanilla} when the module is off. */
	public static int colour(int vanilla) {
		Entity e = drawing;
		if (e == null || Tweaks.hitboxes == null || !Tweaks.hitboxes.isActive()) {
			return vanilla;
		}
		if (e instanceof Player) {
			return Tweaks.hbPlayer.argb();
		}
		if (e instanceof LivingEntity) {
			return Tweaks.hbMob.argb();
		}
		if (e instanceof ItemEntity) {
			return Tweaks.hbItem.argb();
		}
		if (e instanceof Projectile) {
			return Tweaks.hbProjectile.argb();
		}
		return Tweaks.hbOther.argb();
	}
}
