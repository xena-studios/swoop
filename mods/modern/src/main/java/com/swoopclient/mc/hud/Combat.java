package com.swoopclient.mc.hud;

import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.phys.AABB;
//? if >=1.14 {
import net.minecraft.world.phys.EntityHitResult;
//?}
import net.minecraft.world.phys.Vec3;

import java.util.Optional;

/**
 * Your own hits, for the combo and reach displays. Only reads what the client already knows:
 * a hit counts once the server shows the target taking damage.
 */
public final class Combat {
	/** Ticks to wait for the server's "hurt" after swinging. */
	private static final int CONFIRM_TICKS = 6;

	private static int pendingTarget = -1;
	private static double pendingReach;
	private static int pendingTicks;

	private static int comboTarget = -1;
	private static int combo;
	private static long lastHitMs;
	private static double lastReach = -1;
	private static long lastReachMs;
	private static int lastPlayerHurt;

	private Combat() {
	}

	/** You swung at {@code target} (from the attack itself, before it is sent). */
	public static void onAttack(Minecraft client, Player player, Entity target) {
		if (!(target instanceof LivingEntity)) {
			return;
		}
		pendingTarget = target.getId();
		pendingReach = reach(client, player, target);
		pendingTicks = CONFIRM_TICKS;
	}

	public static void tick(Minecraft client, long comboTimeoutMs) {
		if (client.player == null || client.level == null) {
			reset();
			return;
		}
		// Taking damage ends your combo.
		int hurt = client.player.hurtTime;
		if (hurt > lastPlayerHurt && hurt == client.player.hurtDuration && hurt > 0) {
			combo = 0;
		}
		lastPlayerHurt = hurt;

		if (pendingTarget >= 0) {
			Entity e = client.level.getEntity(pendingTarget);
			if (e instanceof LivingEntity && ((LivingEntity) e).hurtTime > 0
					&& ((LivingEntity) e).hurtTime >= ((LivingEntity) e).hurtDuration - 1) {
				combo = pendingTarget == comboTarget ? combo + 1 : 1;
				comboTarget = pendingTarget;
				lastHitMs = System.currentTimeMillis();
				lastReach = pendingReach;
				lastReachMs = lastHitMs;
				pendingTarget = -1;
			} else if (--pendingTicks <= 0) {
				pendingTarget = -1;
			}
		}
		if (combo > 0 && System.currentTimeMillis() - lastHitMs > comboTimeoutMs) {
			combo = 0;
		}
	}

	public static int combo() {
		return combo;
	}

	/** Distance of your last landed hit, or -1 if none within {@code maxAgeMs}. */
	public static double lastReach(long maxAgeMs) {
		return lastReach >= 0 && System.currentTimeMillis() - lastReachMs <= maxAgeMs ? lastReach : -1;
	}

	private static void reset() {
		pendingTarget = -1;
		comboTarget = -1;
		combo = 0;
		lastReach = -1;
		lastPlayerHurt = 0;
	}

	/** From your eyes to where your aim meets the target's hitbox (or its nearest point). */
	private static double reach(Minecraft client, Player player, Entity target) {
		Vec3 eyes = player.getEyePosition(1.0F);
		//? if >=1.14 {
		if (client.hitResult instanceof EntityHitResult && ((EntityHitResult) client.hitResult).getEntity() == target) {
			return eyes.distanceTo(client.hitResult.getLocation());
		}
		//?} else {
		/*if (client.hitResult != null && client.hitResult.entity == target) {
			return eyes.distanceTo(client.hitResult.location);
		}
		*///?}
		Vec3 look = player.getViewVector(1.0F);
		Vec3 far = eyes.add(look.x * 6, look.y * 6, look.z * 6);
		AABB box = target.getBoundingBox().inflate(target.getPickRadius());
		//? if >=1.14 {
		Optional<Vec3> hit = box.clip(eyes, far);
		//?} else {
		/*net.minecraft.world.phys.HitResult r = box.clip(eyes, far, new net.minecraft.core.BlockPos(0, 0, 0));
		Optional<Vec3> hit = r == null ? Optional.<Vec3>empty() : Optional.of(r.location);
		*///?}
		if (hit.isPresent()) {
			return eyes.distanceTo(hit.get());
		}
		double cx = clamp(eyes.x, box.minX, box.maxX);
		double cy = clamp(eyes.y, box.minY, box.maxY);
		double cz = clamp(eyes.z, box.minZ, box.maxZ);
		return eyes.distanceTo(new Vec3(cx, cy, cz));
	}

	private static double clamp(double v, double lo, double hi) {
		return Math.max(lo, Math.min(hi, v));
	}
}
