package com.swoopclient.mc.debug;

/** Heap use sampled every client tick (20 per second), for the memory graph. */
final class MemoryHistory {
	static final int SIZE = 240; // 12 seconds

	/** Used heap per sample, in MiB. */
	final float[] used = new float[SIZE];
	/** Allocated heap per sample, in MiB. */
	final float[] allocated = new float[SIZE];
	/** Index of the next sample. */
	int next;
	int count;

	void sample() {
		Runtime rt = Runtime.getRuntime();
		long total = rt.totalMemory();
		used[next] = (total - rt.freeMemory()) / 1048576f;
		allocated[next] = total / 1048576f;
		next = (next + 1) % SIZE;
		count = Math.min(SIZE, count + 1);
	}

	/** The {@code i}th sample, oldest first ({@code 0 <= i < count}). */
	float usedAt(int i) {
		return used[(next - count + i + SIZE) % SIZE];
	}

	float allocatedAt(int i) {
		return allocated[(next - count + i + SIZE) % SIZE];
	}
}
