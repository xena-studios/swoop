package com.swoopclient.common.render;

import java.util.Arrays;

/**
 * First-fit allocator over a fixed range of units (vertices in a buffer page): free space is a
 * sorted list of runs, and freeing merges a run with its neighbours. Minecraft-free for tests.
 */
public final class RunAllocator {
	private final int capacity;
	/** Free runs as (start, length) pairs, sorted by start. */
	private int[] free = new int[16];
	private int runs;
	private int used;

	public RunAllocator(int capacity) {
		this.capacity = capacity;
		free[0] = 0;
		free[1] = capacity;
		runs = 1;
	}

	public int capacity() {
		return capacity;
	}

	public int used() {
		return used;
	}

	public int freeRuns() {
		return runs;
	}

	/** Start of a free run of {@code n} units, or -1 when none fits. */
	public int allocate(int n) {
		if (n <= 0) {
			throw new IllegalArgumentException("size " + n);
		}
		for (int i = 0; i < runs; i++) {
			int start = free[i * 2], length = free[i * 2 + 1];
			if (length >= n) {
				if (length == n) {
					System.arraycopy(free, (i + 1) * 2, free, i * 2, (runs - i - 1) * 2);
					runs--;
				} else {
					free[i * 2] = start + n;
					free[i * 2 + 1] = length - n;
				}
				used += n;
				return start;
			}
		}
		return -1;
	}

	/** Gives back {@code n} units at {@code start} (as returned by {@link #allocate}). */
	public void free(int start, int n) {
		if (n <= 0 || start < 0 || start + n > capacity) {
			throw new IllegalArgumentException("run " + start + "+" + n);
		}
		int i = 0;
		while (i < runs && free[i * 2] < start) {
			i++;
		}
		boolean prev = i > 0 && free[(i - 1) * 2] + free[(i - 1) * 2 + 1] == start;
		boolean next = i < runs && start + n == free[i * 2];
		if (i > 0 && free[(i - 1) * 2] + free[(i - 1) * 2 + 1] > start || i < runs && start + n > free[i * 2]) {
			throw new IllegalStateException("double free of " + start + "+" + n);
		}
		if (prev && next) {
			free[(i - 1) * 2 + 1] += n + free[i * 2 + 1];
			System.arraycopy(free, (i + 1) * 2, free, i * 2, (runs - i - 1) * 2);
			runs--;
		} else if (prev) {
			free[(i - 1) * 2 + 1] += n;
		} else if (next) {
			free[i * 2] = start;
			free[i * 2 + 1] += n;
		} else {
			if ((runs + 1) * 2 > free.length) {
				free = Arrays.copyOf(free, free.length * 2);
			}
			System.arraycopy(free, i * 2, free, (i + 1) * 2, (runs - i) * 2);
			free[i * 2] = start;
			free[i * 2 + 1] = n;
			runs++;
		}
		used -= n;
	}
}
