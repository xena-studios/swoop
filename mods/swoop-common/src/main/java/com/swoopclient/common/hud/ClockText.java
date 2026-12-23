package com.swoopclient.common.hud;

import java.text.SimpleDateFormat;
import java.util.Date;

/**
 * The computer's time as HUD text ("14:05", "2:05 PM", with or without seconds), formatted at
 * most once a second: every other frame gets the same {@code String} back.
 * Render thread only.
 */
public final class ClockText {
	private SimpleDateFormat format;
	private String pattern;
	private long second = Long.MIN_VALUE;
	private String text = "";

	public String get(long nowMillis, boolean twelveHour, boolean seconds) {
		String p = twelveHour ? (seconds ? "h:mm:ss a" : "h:mm a") : (seconds ? "HH:mm:ss" : "HH:mm");
		long s = Math.floorDiv(nowMillis, 1000L);
		if (p != pattern || s != second) {
			if (p != pattern || Math.floorDiv(s, 60L) != Math.floorDiv(second, 60L)) {
				// New each minute too, so a change of time zone shows as it did before.
				format = new SimpleDateFormat(p);
				pattern = p;
			}
			second = s;
			String t = format.format(new Date(nowMillis));
			if (!t.equals(text)) {
				text = t;
			}
		}
		return text;
	}
}
