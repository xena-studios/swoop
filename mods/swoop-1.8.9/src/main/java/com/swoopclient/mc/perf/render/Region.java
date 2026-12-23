package com.swoopclient.mc.perf.render;

import java.util.ArrayList;
import java.util.List;

/** An 8×4×8-section block of the world, with vertex buffer pages for each solid/cutout layer. */
final class Region {
	final long key;
	/** Block position of the region's corner: vertex positions are relative to it. */
	final int x, y, z;
	@SuppressWarnings("unchecked")
	private final List<Page>[] pages = new List[3];
	int stamp;

	Region(long key, int x, int y, int z) {
		this.key = key;
		this.x = x;
		this.y = y;
		this.z = z;
		for (int i = 0; i < pages.length; i++) {
			pages[i] = new ArrayList<Page>(2);
		}
	}

	Page allocate(int layer, int vertices, Slot slot) {
		List<Page> list = pages[layer];
		for (int i = 0, n = list.size(); i < n; i++) {
			Page p = list.get(i);
			int at = p.allocate(vertices);
			if (at >= 0) {
				slot.page = p;
				slot.offset = at;
				p.live++;
				return p;
			}
		}
		Page p = new Page(Math.max(Page.DEFAULT_VERTICES, Integer.highestOneBit(vertices) << 1));
		list.add(p);
		slot.page = p;
		slot.offset = p.allocate(vertices);
		p.live++;
		return p;
	}

	/** Drops pages left with nothing in them. */
	void prune(Page page) {
		if (page.live == 0) {
			for (List<Page> list : pages) {
				if (list.remove(page)) {
					page.delete();
					return;
				}
			}
		}
	}

	boolean isEmpty() {
		for (List<Page> list : pages) {
			if (!list.isEmpty()) {
				return false;
			}
		}
		return true;
	}

	void beginFrame() {
		for (List<Page> list : pages) {
			for (int i = 0, n = list.size(); i < n; i++) {
				list.get(i).reset();
			}
		}
	}

	void draw(int layer) {
		List<Page> list = pages[layer];
		for (int i = 0, n = list.size(); i < n; i++) {
			list.get(i).draw();
		}
	}

	void delete() {
		for (List<Page> list : pages) {
			for (Page p : list) {
				p.delete();
			}
			list.clear();
		}
	}

	int pageCount() {
		int n = 0;
		for (List<Page> list : pages) {
			n += list.size();
		}
		return n;
	}

	long bytes() {
		long b = 0;
		for (List<Page> list : pages) {
			for (Page p : list) {
				b += (long) p.capacity * RegionRenderer.STRIDE;
			}
		}
		return b;
	}
}
