package com.swoopclient.mc.hud;

import java.util.ArrayDeque;

/** Recent mouse clicks in play, for clicks-per-second. */
public final class Clicks {
	private static final long WINDOW_MS = 1000;
	private static final ArrayDeque<Long> LEFT = new ArrayDeque<Long>();
	private static final ArrayDeque<Long> RIGHT = new ArrayDeque<Long>();

	private Clicks() {
	}

	/** From the game's key handling: -100 is the left mouse button, -99 the right. */
	public static void onKey(int code) {
		if (code == -100) {
			add(LEFT);
		} else if (code == -99) {
			add(RIGHT);
		}
	}

	public static int left() {
		return count(LEFT);
	}

	public static int right() {
		return count(RIGHT);
	}

	private static synchronized void add(ArrayDeque<Long> q) {
		q.addLast(System.currentTimeMillis());
		if (q.size() > 100) {
			q.removeFirst();
		}
	}

	private static synchronized int count(ArrayDeque<Long> q) {
		long cutoff = System.currentTimeMillis() - WINDOW_MS;
		while (!q.isEmpty() && q.peekFirst() < cutoff) {
			q.removeFirst();
		}
		return q.size();
	}
}
