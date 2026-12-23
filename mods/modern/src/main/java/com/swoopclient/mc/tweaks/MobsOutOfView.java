package com.swoopclient.mc.tweaks;

//? if >=26.4 {
import com.swoopclient.mc.mixin.FrustumAccessor;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.renderer.culling.Frustum;
import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.client.renderer.entity.LivingEntityRenderer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.Leashable;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;

import java.lang.reflect.Method;
import java.util.IdentityHashMap;
import java.util.Map;
//?}

/**
 * A quick look before the game's own visibility check of a mob. That check builds the mob's exact
 * box and tests it against the view, with Sodium twice, for every mob in the world and every frame.
 * Here a ball well larger than the box is tested first: when it's outside the view the box is too,
 * and the game would say no. It only ever says no where the game would; everything with a rule of
 * its own (renderers that change the check, leashes, what the player rides, players) goes to the
 * game. Measured in docs/bench-modern.md.
 */
public final class MobsOutOfView {
	//? if >=26.4 {
	/** Per class of mob: whether its renderer keeps to the game's usual check. */
	private static final Map<Class<?>, Boolean> KNOWN = new IdentityHashMap<>();

	public static boolean skip(Entity e, Frustum view) {
		if (!(e instanceof LivingEntity) || e instanceof Player || view.getClass() != Frustum.class) {
			return false;
		}
		float w = e.getBbWidth(), h = e.getBbHeight();
		double x = e.getX(), y = e.getY(), z = e.getZ();
		// It is drawn somewhere between its last two positions; one that jumps further goes to the game.
		if (!(w + h <= 8 && Math.abs(x - e.xOld) + Math.abs(y - e.yOld) + Math.abs(z - e.zOld) <= 2) || !usual(e)) {
			return false;
		}
		// The box reaches (w + h) from its middle at most, plus the game's own half block, a dragon
		// head's half and the two blocks above.
		if (((FrustumAccessor) view).swoop$planes().testSphere((float) (x - view.getCamX()), (float) (y + h / 2 - view.getCamY()),
				(float) (z - view.getCamZ()), w + h + 4)) {
			return false;
		}
		if (e instanceof Leashable && ((Leashable) e).getLeashHolder() != null) {
			return false;
		}
		Entity player = Mc.client().player;
		return player == null || !e.hasIndirectPassenger(player);
	}

	private static boolean usual(Entity e) {
		Boolean known = KNOWN.get(e.getClass());
		if (known == null) {
			known = keepsCheck(Mc.client().getEntityRenderDispatcher().getRenderer(e).getClass());
			KNOWN.put(e.getClass(), known);
		}
		return known;
	}

	private static boolean keepsCheck(Class<?> renderer) {
		for (Class<?> c = renderer; c != EntityRenderer.class; c = c.getSuperclass()) {
			if (c == null) {
				return false;
			}
			for (Method m : c.getDeclaredMethods()) {
				String n = m.getName();
				if (n.equals("shouldRender") || n.equals("affectedByCulling")
						|| n.equals("getBoundingBoxForCulling") && c != LivingEntityRenderer.class) {
					return false;
				}
			}
		}
		return true;
	}
	//?}

	private MobsOutOfView() {
	}
}
