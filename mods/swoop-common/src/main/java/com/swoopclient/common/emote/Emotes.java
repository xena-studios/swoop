package com.swoopclient.common.emote;

import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;

/**
 * Who is playing which emote now. An emote eases in and out over {@link #BLEND_MS}, and ends early
 * when its player moves. Client thread only.
 */
public final class Emotes {
	static final long BLEND_MS = 180;
	/** The shortest time between two of your own, so a held key can't flood friends. */
	static final long OWN_EVERY_MS = 700;
	/** Blocks a player may drift (lag, a push) before their emote ends. */
	private static final double DRIFT = 0.15;
	private static final int MAX = 64;

	private final Map<UUID, Playing> playing = new HashMap<UUID, Playing>();
	private final float[] scratch = new float[Emote.ANGLES];
	private long lastOwn = Long.MIN_VALUE / 2;

	private static final class Playing {
		final Emote emote;
		final long start;
		long end;
		boolean placed;
		double x, y, z;

		Playing(Emote emote, long now) {
			this.emote = emote;
			this.start = now;
			this.end = now + emote.millis();
		}
	}

	/** Starts an emote for a player, in place of the one they're playing. */
	public void start(UUID player, Emote emote, long now) {
		if (player == null || emote == null || (playing.size() >= MAX && !playing.containsKey(player))) {
			return;
		}
		playing.put(player, new Playing(emote, now));
	}

	/** Starts your own; false when it's too soon after the last one. */
	public boolean startOwn(UUID player, Emote emote, long now) {
		if (now - lastOwn < OWN_EVERY_MS) {
			return false;
		}
		lastOwn = now;
		start(player, emote, now);
		return true;
	}

	/** Eases a player's emote out now. */
	public void stop(UUID player, long now) {
		Playing p = playing.get(player);
		if (p != null) {
			p.end = Math.min(p.end, now + BLEND_MS);
		}
	}

	/** Where a player stands this tick: moving from where the emote began ends it. */
	public void at(UUID player, double x, double y, double z, long now) {
		Playing p = playing.get(player);
		if (p == null) {
			return;
		}
		if (!p.placed) {
			p.placed = true;
			p.x = x;
			p.y = y;
			p.z = z;
		} else if (Math.abs(x - p.x) > DRIFT || Math.abs(y - p.y) > DRIFT || Math.abs(z - p.z) > DRIFT) {
			stop(player, now);
		}
	}

	/** Forgets emotes that have ended. */
	public void tick(long now) {
		for (Iterator<Playing> it = playing.values().iterator(); it.hasNext();) {
			if (now >= it.next().end) {
				it.remove();
			}
		}
	}

	public void clear() {
		playing.clear();
	}

	/** Nobody is playing one: the renderer's quick way out. */
	public boolean isEmpty() {
		return playing.isEmpty();
	}

	public boolean isPlaying(UUID player) {
		return playing.containsKey(player);
	}

	/**
	 * Poses a player's model: {@code angles} holds what the game set ({@link Emote#HEAD_X} and so
	 * on) and gets the emote's. False, with nothing changed, when they aren't playing one.
	 */
	public boolean pose(UUID player, long now, float[] angles) {
		Playing p = playing.get(player);
		if (p == null || now >= p.end || now < p.start) {
			return false;
		}
		float in = Math.min(1f, (now - p.start) / (float) BLEND_MS);
		float out = Math.min(1f, (p.end - now) / (float) BLEND_MS);
		float w = Math.min(in, out);
		w = w * w * (3f - 2f * w);
		System.arraycopy(angles, 0, scratch, 0, Emote.ANGLES);
		p.emote.pose((now - p.start) / 1000f, scratch);
		for (int i = 0; i < Emote.ANGLES; i++) {
			angles[i] += (scratch[i] - angles[i]) * w;
		}
		return true;
	}
}
