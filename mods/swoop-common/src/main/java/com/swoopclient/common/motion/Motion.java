package com.swoopclient.common.motion;

/**
 * Shared motion settings: the clock every animation reads, the durations Swoop uses, and
 * "Reduce motion", which makes every animation finish instantly.
 */
public final class Motion {
	// Durations, in milliseconds. UI motion stays under 300ms; toasts and screen entrances
	// are the deliberate exceptions.
	/** A button pushing down under the cursor. */
	public static final int PRESS = 90;
	/** A button coming back up after a press. */
	public static final int RELEASE = 160;
	/** Hover highlights and colour changes. */
	public static final int HOVER = 140;
	/** Switches, slider handles, small state changes. */
	public static final int SMALL = 170;
	/** Sections opening and closing, tab indicators, panels moving. */
	public static final int MEDIUM = 240;
	/** One screen handing over to the next. */
	public static final int SCREEN = 260;
	/** A notice sliding in. */
	public static final int TOAST = 360;
	/** Delay between items entering one after another. */
	public static final int STAGGER = 45;

	/** Swapped in tests; otherwise the system clock. */
	private static Clock clock = new Clock() {
		@Override
		public long nanos() {
			return System.nanoTime();
		}
	};
	private static Flag reduced = new Flag() {
		@Override
		public boolean isOn() {
			return false;
		}
	};

	private Motion() {
	}

	/** Time source. */
	public interface Clock {
		long nanos();
	}

	/** Where "Reduce motion" is read from (a setting, in the game). */
	public interface Flag {
		boolean isOn();
	}

	public static long nanos() {
		return clock.nanos();
	}

	/** Milliseconds since {@code startNanos}. */
	public static float millisSince(long startNanos) {
		return (clock.nanos() - startNanos) / 1_000_000f;
	}

	/** True when animations should cut straight to their end state. */
	public static boolean reduced() {
		return reduced.isOn();
	}

	public static void setReducedFlag(Flag flag) {
		reduced = flag;
	}

	public static void setClock(Clock c) {
		clock = c;
	}

	/**
	 * Eased progress (0..1) of something that started at {@code startNanos}, after
	 * {@code delayMs}, lasting {@code durationMs}. Instant when motion is reduced.
	 */
	public static float progress(long startNanos, float delayMs, float durationMs) {
		if (reduced()) {
			return 1;
		}
		return Ease.out((millisSince(startNanos) - delayMs) / durationMs);
	}
}
