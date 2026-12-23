package com.swoopclient.common.motion;

/**
 * A value that chases a moving target with a little physical weight, keeping its velocity when
 * the target changes. For things that follow the pointer or settle into place (an element
 * snapping to a guide), where a fixed-length tween would restart and stutter.
 * <p>
 * Steps by real elapsed time, so it behaves the same at any frame rate. Allocation-free.
 */
public final class Spring {
	private final float stiffness;
	private final float damping;
	private float value;
	private float velocity;
	private long last;

	/**
	 * @param stiffness how hard it pulls toward the target (per second squared)
	 * @param damping   how quickly motion dies away (per second); {@code 2*sqrt(stiffness)} is
	 *                  critically damped: fastest settle with no overshoot
	 */
	public Spring(float value, float stiffness, float damping) {
		this.value = value;
		this.stiffness = stiffness;
		this.damping = damping;
		this.last = Motion.nanos();
	}

	/** A fast, critically damped spring: settles in roughly 120ms without overshoot. */
	public static Spring snappy(float value) {
		return new Spring(value, 1600, 80);
	}

	/** Advance to now, pulled toward {@code target}; returns the new value. */
	public float update(float target) {
		long now = Motion.nanos();
		float dt = (now - last) / 1_000_000_000f;
		last = now;
		if (Motion.reduced()) {
			value = target;
			velocity = 0;
			return value;
		}
		// Long pauses (a frozen window, the first frame) shouldn't fling the value.
		if (dt > 0.05f) {
			dt = 0.05f;
		}
		// Small fixed sub-steps keep the integration stable at low frame rates.
		while (dt > 0) {
			float step = Math.min(dt, 1 / 240f);
			float force = stiffness * (target - value) - damping * velocity;
			velocity += force * step;
			value += velocity * step;
			dt -= step;
		}
		if (Math.abs(target - value) < 0.01f && Math.abs(velocity) < 0.05f) {
			value = target;
			velocity = 0;
		}
		return value;
	}

	public float get() {
		return value;
	}

	/** Jump to {@code v} with no motion. */
	public void snap(float v) {
		value = v;
		velocity = 0;
		last = Motion.nanos();
	}

	public boolean atRest(float target) {
		return value == target && velocity == 0;
	}
}
