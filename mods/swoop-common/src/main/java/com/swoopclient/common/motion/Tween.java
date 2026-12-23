package com.swoopclient.common.motion;

/**
 * One animated number that can be pointed somewhere new at any time. Retargeting starts from
 * wherever the value is right now, so an animation interrupted halfway never jumps.
 * <p>
 * Reading {@link #get()} allocates nothing, so tweens are safe to read every frame.
 */
public final class Tween {
	/** Which curve a tween uses. */
	public enum Curve {
		OUT, IN_OUT
	}

	private float from;
	private float to;
	private long start;
	private float duration;
	private Curve curve = Curve.OUT;

	public Tween(float value) {
		this.from = value;
		this.to = value;
		this.start = Motion.nanos();
	}

	/** The value now. */
	public float get() {
		if (duration <= 0 || Motion.reduced()) {
			return to;
		}
		float t = Motion.millisSince(start) / duration;
		if (t >= 1) {
			return to;
		}
		return Ease.lerp(from, to, curve == Curve.OUT ? Ease.out(t) : Ease.inOut(t));
	}

	/** Where it is heading. */
	public float target() {
		return to;
	}

	/** Head for {@code target} over {@code durationMs}, with the default ease-out. */
	public Tween animateTo(float target, int durationMs) {
		return animateTo(target, durationMs, Curve.OUT);
	}

	/** Head for {@code target}. Does nothing if that is already the target. */
	public Tween animateTo(float target, int durationMs, Curve c) {
		if (target == to) {
			return this;
		}
		float now = get();
		from = now;
		to = target;
		start = Motion.nanos();
		duration = durationMs;
		curve = c;
		return this;
	}

	/** Jump straight to {@code value}. */
	public Tween snap(float value) {
		from = value;
		to = value;
		duration = 0;
		return this;
	}

	/** Still moving. */
	public boolean running() {
		return get() != to;
	}

	/** Head for 1 or 0: handy for on/off states. */
	public Tween toggle(boolean on, int durationMs) {
		return animateTo(on ? 1 : 0, durationMs);
	}
}
