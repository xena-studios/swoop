package com.swoopclient.common.debug;

import java.util.ArrayList;
import java.util.List;

/** One titled group of the debug screen, e.g. "Performance", with label/value rows. */
public final class Section {
	public final String id;
	public final String title;
	public final List<Row> rows = new ArrayList<Row>();

	public Section(String id, String title) {
		this.id = id;
		this.title = title;
	}

	public Section row(String label, String value) {
		return row(label, value, Level.NONE);
	}

	public Section row(String label, String value, Level level) {
		rows.add(new Row(label, value, level, -1));
		return this;
	}

	/** A row with a 0..1 bar under the value (memory use). */
	public Section bar(String label, String value, Level level, float fraction) {
		rows.add(new Row(label, value, level, Math.max(0, Math.min(1, fraction))));
		return this;
	}

	public boolean isEmpty() {
		return rows.isEmpty();
	}

	public static final class Row {
		public final String label;
		public final String value;
		public final Level level;
		/** 0..1 for a bar under the row, or -1 for none. */
		public final float bar;

		public Row(String label, String value, Level level, float bar) {
			this.label = label;
			this.value = value;
			this.level = level;
			this.bar = bar;
		}
	}
}
