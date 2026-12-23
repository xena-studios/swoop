package com.swoopclient.common.hud;

/**
 * Rows of [label, value] text for a HUD element (coordinates, compact potion effects), refilled
 * every frame without allocating: keep one per element and {@link #clear} it before adding.
 * An empty label shows the value alone.
 */
public final class Rows {
	private String[] labels = new String[8];
	private String[] values = new String[8];
	private int size;

	public void clear() {
		size = 0;
	}

	public void add(String label, String value) {
		if (size == labels.length) {
			labels = java.util.Arrays.copyOf(labels, size * 2);
			values = java.util.Arrays.copyOf(values, size * 2);
		}
		labels[size] = label;
		values[size] = value;
		size++;
	}

	public int size() {
		return size;
	}

	public boolean isEmpty() {
		return size == 0;
	}

	public String label(int i) {
		return labels[i];
	}

	public String value(int i) {
		return values[i];
	}
}
