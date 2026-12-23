package com.swoopclient.mc.hud;

import net.minecraft.client.MinecraftClient;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.math.Box;
import net.minecraft.util.math.Vec3d;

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
	public static void onAttack(MinecraftClient client, PlayerEntity player, Entity target) {
		if (!(target instanceof LivingEntity)) {
			return;
		}
		pendingTarget = target.getEntityId();
		pendingReach = reach(client, player, target);
		pendingTicks = CONFIRM_TICKS;
	}

	public static void tick(MinecraftClient client, long comboTimeoutMs) {
		if (client.player == null || client.world == null) {
			reset();
			return;
		}
		// Taking damage ends your combo.
		int hurt = client.player.hurtTime;
		if (hurt > lastPlayerHurt && hurt == client.player.maxHurtTime && hurt > 0) {
			combo = 0;
		}
		lastPlayerHurt = hurt;

		if (pendingTarget >= 0) {
			Entity e = client.world.getEntityById(pendingTarget);
			if (e instanceof LivingEntity && ((LivingEntity) e).hurtTime > 0
					&& ((LivingEntity) e).hurtTime >= ((LivingEntity) e).maxHurtTime - 1) {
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
	private static double reach(MinecraftClient client, PlayerEntity player, Entity target) {
		Vec3d eyes = com.swoopclient.mc.core.Mc.eyes(player, 1.0F);
		BlockHitResult aim = client.result;
		if (aim != null && aim.entity == target && aim.pos != null) {
			return eyes.distanceTo(aim.pos);
		}
		Vec3d look = com.swoopclient.mc.core.Mc.look(player, 1.0F);
		Vec3d far = eyes.add(look.x * 6, look.y * 6, look.z * 6);
		Box box = com.swoopclient.mc.core.Mc.box(target).expand(target.getTargetingMargin(), target.getTargetingMargin(), target.getTargetingMargin());
		BlockHitResult hit = box.method_585(eyes, far);
		if (hit != null && hit.pos != null) {
			return eyes.distanceTo(hit.pos);
		}
		double cx = clamp(eyes.x, box.minX, box.maxX);
		double cy = clamp(eyes.y, box.minY, box.maxY);
		double cz = clamp(eyes.z, box.minZ, box.maxZ);
		return eyes.distanceTo(com.swoopclient.mc.core.Mc.vec(cx, cy, cz));
	}

	private static double clamp(double v, double lo, double hi) {
		return Math.max(lo, Math.min(hi, v));
	}
}
