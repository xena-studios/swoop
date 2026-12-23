package com.swoopclient.mc.platform;

import net.minecraft.world.effect.MobEffect;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.effect.MobEffects;

import java.util.ArrayList;
import java.util.List;

/** Status effects, the same way on every version (26.x wraps effects in registry holders). */
public final class Effects {
	private Effects() {
	}

	public static MobEffect effect(MobEffectInstance e) {
		//? if >=1.20.5 {
		return e.getEffect().value();
		//?} else {
		/*return e.getEffect();
		*///?}
	}

	public static String name(MobEffectInstance e) {
		return effect(e).getDisplayName().getString();
	}

	public static int color(MobEffectInstance e) {
		return 0xFF000000 | effect(e).getColor();
	}

	/** Effects without an end (vanilla shows no time for them). */
	public static boolean infinite(MobEffectInstance e) {
		//? if >=1.19.4 {
		return e.isInfiniteDuration();
		//?} else if >=1.19.3 {
		/*return false; // 1.19.3 has no endless effects and no "no counter" flag
		*///?} else {
		/*return e.isNoCounter();
		*///?}
	}

	/** Time left as m:ss, or "∞". */
	public static String duration(MobEffectInstance e) {
		if (infinite(e)) {
			return "∞";
		}
		int seconds = Math.max(0, e.getDuration() / 20);
		int h = seconds / 3600;
		int m = seconds / 60 % 60;
		int s = seconds % 60;
		return h > 0 ? String.format("%d:%02d:%02d", h, m, s) : String.format("%d:%02d", m, s);
	}

	/** Examples for the HUD editor's preview. */
	public static List<MobEffectInstance> samples() {
		List<MobEffectInstance> out = new ArrayList<MobEffectInstance>();
		//? if >=1.21.5 {
		out.add(new MobEffectInstance(MobEffects.SPEED, 1800, 1));
		out.add(new MobEffectInstance(MobEffects.STRENGTH, 900, 0));
		//?} else {
		/*out.add(new MobEffectInstance(MobEffects.MOVEMENT_SPEED, 1800, 1));
		out.add(new MobEffectInstance(MobEffects.DAMAGE_BOOST, 900, 0));
		*///?}
		out.add(new MobEffectInstance(MobEffects.FIRE_RESISTANCE, 3600, 0));
		return out;
	}
}
