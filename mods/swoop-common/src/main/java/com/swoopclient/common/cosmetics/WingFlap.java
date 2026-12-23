package com.swoopclient.common.cosmetics;

/**
 * How the wings move: a slow, gentle beat; quicker and wider when sprinting or flying; folded back
 * along the body while sneaking. Changes of state ease in over a few ticks instead of jumping, and
 * the beat keeps its phase when it speeds up. One per drawn player; fed the entity's age in ticks
 * (with the partial tick) every frame.
 *
 * <p>Two angles come out: the sweep, how far the wing turns back from the plane of the back
 * (0 = spread flat out to the side, 90 = pointing straight back), and the lift, how far the tip is
 * raised (negative: lowered). The beat is mostly lift, with a little sweep.
 */
public final class WingFlap {
	/** Beat speed in radians per tick, beat size and sweep in degrees. */
	static final float IDLE_SPEED = 0.11f;
	static final float IDLE_BEAT = 9f;
	static final float IDLE_SWEEP = 30f;
	static final float IDLE_LIFT = 8f;
	static final float FAST_SPEED = 0.42f;
	static final float FAST_BEAT = 24f;
	static final float FAST_SWEEP = 20f;
	static final float FOLDED_BEAT = 1.5f;
	static final float FOLDED_SWEEP = 70f;
	static final float FOLDED_LIFT = -10f;
	/** How quickly a change of state is followed (per tick). */
	static final float EASE = 0.18f;

	private float phase;
	private float lastAge = Float.NaN;
	private float speed = IDLE_SPEED;
	private float beat = IDLE_BEAT;
	private float sweepBase = IDLE_SWEEP;
	private float liftBase = IDLE_LIFT;
	private float sweep = IDLE_SWEEP;
	private float lift = IDLE_LIFT;

	/**
	 * @param ageTicks the entity's age in ticks, with the partial tick
	 * @param fast     sprinting or flying
	 * @param folded   sneaking
	 */
	public void update(float ageTicks, boolean fast, boolean folded) {
		float dt = Float.isNaN(lastAge) ? 0 : ageTicks - lastAge;
		if (dt < 0 || dt > 20) {
			dt = 0; // the player respawned, or this wasn't drawn for a while: no catch-up
		}
		lastAge = ageTicks;
		float tSpeed = folded ? IDLE_SPEED * 0.5f : fast ? FAST_SPEED : IDLE_SPEED;
		float tBeat = folded ? FOLDED_BEAT : fast ? FAST_BEAT : IDLE_BEAT;
		float tSweep = folded ? FOLDED_SWEEP : fast ? FAST_SWEEP : IDLE_SWEEP;
		float tLift = folded ? FOLDED_LIFT : IDLE_LIFT;
		float a = 1f - (float) Math.pow(1f - EASE, dt);
		speed += (tSpeed - speed) * a;
		beat += (tBeat - beat) * a;
		sweepBase += (tSweep - sweepBase) * a;
		liftBase += (tLift - liftBase) * a;
		phase = (phase + speed * dt) % (float) (Math.PI * 2);
		float s = (float) Math.sin(phase);
		lift = liftBase + beat * s;
		// The tips come back a little on the downstroke.
		sweep = sweepBase - beat * 0.3f * s;
	}

	/** Degrees the wing turns back from the plane of the back (around the body's vertical axis). */
	public float sweep() {
		return sweep;
	}

	/** Degrees the tip is raised (negative: lowered). */
	public float lift() {
		return lift;
	}
}
