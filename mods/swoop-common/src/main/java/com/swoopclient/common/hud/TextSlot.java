package com.swoopclient.common.hud;

/**
 * One piece of HUD text that is rebuilt only when what it shows changes. A frame that shows the
 * same thing as the last one allocates nothing and gets back the very same {@code String}, so
 * whatever is cached further on (its width, its laid-out glyphs) can be checked by identity.
 * <pre>
 * if (fps.changed(Mc.fps())) {
 *     fps.start().append(Mc.fps());
 *     fps.done();
 * }
 * return fps.get();
 * </pre>
 * Render thread only.
 */
public final class TextSlot {
	private final StringBuilder b = new StringBuilder(32);
	private String text = "";
	private boolean keyed;
	private long keyA;
	private long keyB;
	private Object keyC;

	/** True (and remembers the inputs) when they differ from the last call's. */
	public boolean changed(long a) {
		return changed(a, 0, null);
	}

	public boolean changed(long a, long b) {
		return changed(a, b, null);
	}

	/** {@code c} is compared by identity (an enum, a setting's value, a cached string). */
	public boolean changed(long a, long b, Object c) {
		if (keyed && a == keyA && b == keyB && c == keyC) {
			return false;
		}
		keyed = true;
		keyA = a;
		keyB = b;
		keyC = c;
		return true;
	}

	/** Forget the inputs: the next {@link #changed} is true. */
	public void invalidate() {
		keyed = false;
	}

	/** An empty builder to write the new text into; finish with {@link #done}. */
	public StringBuilder start() {
		b.setLength(0);
		return b;
	}

	/** The built text; the previous {@code String} when the characters are the same. */
	public String done() {
		if (!text.contentEquals(b)) {
			text = b.toString();
		}
		return text;
	}

	/** Replace the text with {@code s}, keeping the previous {@code String} when equal. */
	public String set(String s) {
		if (s == null) {
			s = "";
		}
		if (!text.equals(s)) {
			text = s;
		}
		return text;
	}

	public String get() {
		return text;
	}

	/** {@code v} as decimal text. */
	public String of(int v) {
		if (changed(v)) {
			start().append(v);
			done();
		}
		return text;
	}

	/** {@code v} followed by {@code suffix} (a constant), e.g. "42 ms". */
	public String of(int v, String suffix) {
		if (changed(v, 0, suffix)) {
			start().append(v).append(suffix);
			done();
		}
		return text;
	}
}
