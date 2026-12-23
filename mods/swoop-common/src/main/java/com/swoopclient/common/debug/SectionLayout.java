package com.swoopclient.common.debug;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Where each debug section goes: left or right column (or hidden), and in which order.
 * Sections with the same order keep the order they were given in.
 */
public final class SectionLayout {
	public static final String LEFT = "left";
	public static final String RIGHT = "right";
	public static final String HIDDEN = "hidden";

	/** A section's placement as the player set it. */
	public static final class Slot {
		public final String id;
		public final String side;
		public final int order;

		public Slot(String id, String side, int order) {
			this.id = id;
			this.side = side;
			this.order = order;
		}
	}

	private SectionLayout() {
	}

	/** The ids on {@code side}, in display order. */
	public static List<String> column(List<Slot> slots, String side) {
		List<Slot> picked = new ArrayList<Slot>();
		for (Slot s : slots) {
			if (side.equals(s.side)) {
				picked.add(s);
			}
		}
		// Stable sort: equal orders keep their given order.
		Collections.sort(picked, new Comparator<Slot>() {
			@Override
			public int compare(Slot a, Slot b) {
				return a.order < b.order ? -1 : a.order == b.order ? 0 : 1;
			}
		});
		List<String> ids = new ArrayList<String>(picked.size());
		for (Slot s : picked) {
			ids.add(s.id);
		}
		return ids;
	}
}
