package com.swoopclient.common.hud;

import java.text.DecimalFormatSymbols;
import java.util.Locale;

/**
 * {@code String.format("%.Nf", value)} written into a {@code StringBuilder} without building a
 * string, for numbers shown every frame (frame times, TPS). The same text as {@code String.format}
 * in the default format locale: Java rounds the shortest decimal form of the double half up, and
 * that is decided here by comparing with the boundary doubles (a decimal and the double nearest
 * it order the same way against any other double). Render thread only.
 */
public final class Decimal {
	private static Locale locale;
	private static char zero;
	private static char point;

	private Decimal() {
	}

	/** Appends {@code value} with {@code decimals} (0 to 3) places, as {@code %.<decimals>f}. */
	public static StringBuilder append(StringBuilder out, double value, int decimals) {
		if (!(value >= 0) || value > 1e12 || decimals < 0 || decimals > 3) {
			// Negative, NaN, huge: rare, so the plain way.
			return out.append(String.format("%." + decimals + "f", value));
		}
		symbols();
		long scale = decimals == 0 ? 1 : decimals == 1 ? 10 : decimals == 2 ? 100 : 1000;
		// q: the value truncated to the places shown, exactly as its decimal digits read.
		long q = (long) Math.floor(value * scale);
		while ((q + 1) / (double) scale <= value) {
			q++;
		}
		while (q > 0 && q / (double) scale > value) {
			q--;
		}
		// Half up: at or past the halfway decimal (the double nearest it, from one division).
		if (value >= (2 * q + 1) / (2.0 * scale)) {
			q++;
		}
		long whole = q / scale;
		long frac = q % scale;
		digits(out, whole);
		if (decimals > 0) {
			out.append(point);
			for (long s = scale / 10; s >= 1; s /= 10) {
				out.append((char) (zero + (int) (frac / s % 10)));
			}
		}
		return out;
	}

	private static void digits(StringBuilder out, long v) {
		if (v >= 10) {
			digits(out, v / 10);
		}
		out.append((char) (zero + (int) (v % 10)));
	}

	/** The format locale's zero digit and decimal point, as Formatter uses them. */
	private static void symbols() {
		Locale l = Locale.getDefault(Locale.Category.FORMAT);
		if (l != locale) {
			DecimalFormatSymbols s = DecimalFormatSymbols.getInstance(l);
			zero = s.getZeroDigit();
			point = s.getDecimalSeparator();
			locale = l;
		}
	}
}
