package com.swoopclient.common.serverapi;

/** A short message a server shows the player as a toast. */
public final class Notification {
	/** Longest title kept; a toast has room for one line of it. */
	public static final int MAX_TITLE = 64;
	/** Longest text kept; a toast shows a few lines of it. */
	public static final int MAX_TEXT = 256;

	public final String title;
	public final String text;
	/** How long it stays on screen, clamped to 1–30 seconds. */
	public final double seconds;

	/** {@code title} and {@code text} are cut to {@link #MAX_TITLE} and {@link #MAX_TEXT} characters. */
	public Notification(String title, String text, double seconds) {
		this.title = clip(title == null ? "" : title, MAX_TITLE);
		this.text = clip(text == null ? "" : text, MAX_TEXT);
		this.seconds = Double.isNaN(seconds) ? 5 : Math.max(1, Math.min(30, seconds));
	}

	/** At most {@code max} chars of {@code s}, never ending on half a surrogate pair. */
	static String clip(String s, int max) {
		if (s.length() <= max) {
			return s;
		}
		int end = Character.isHighSurrogate(s.charAt(max - 1)) ? max - 1 : max;
		return s.substring(0, end);
	}

	@Override
	public String toString() {
		return title + ": " + text;
	}
}
