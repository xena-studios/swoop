package com.swoopclient.common.debug;

/** How healthy a debug value is, for colour coding. */
public enum Level {
	/** Not judged: plain text. */
	NONE,
	GOOD,
	WARN,
	BAD;

	/**
	 * Grade {@code value} where higher is better (FPS, TPS): at least {@code good} is good, at
	 * least {@code warn} is a warning, anything lower is bad.
	 */
	public static Level higherIsBetter(double value, double good, double warn) {
		if (value >= good) {
			return GOOD;
		}
		return value >= warn ? WARN : BAD;
	}

	/**
	 * Grade {@code value} where lower is better (frame time, ping, memory use): at most
	 * {@code good} is good, at most {@code warn} is a warning, anything higher is bad.
	 */
	public static Level lowerIsBetter(double value, double good, double warn) {
		if (value <= good) {
			return GOOD;
		}
		return value <= warn ? WARN : BAD;
	}
}
