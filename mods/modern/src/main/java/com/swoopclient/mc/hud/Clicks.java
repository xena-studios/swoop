package com.swoopclient.mc.hud;

import java.util.ArrayDeque;

/** Recent mouse clicks in play, for clicks-per-second, and which buttons are held. */
public final class Clicks {
	private static final long WINDOW_MS = 1000;
	private static final ArrayDeque<Long> LEFT = new ArrayDeque<Long>();
	private static final ArrayDeque<Long> RIGHT = new ArrayDeque<Long>();
	private static final boolean[] DOWN = new boolean[8];

	private Clicks() {
	}

	/** From the mouse handler: GLFW button (0 left, 1 right), action 1 press / 0 release. */
	public static void onButton(int button, int action, boolean inGame) {
		if (button >= 0 && button < DOWN.length) {
			DOWN[button] = action != 0;
		}
		if (action != 1 || !inGame) {
			return;
		}
		if (button == 0) {
			add(LEFT);
		} else if (button == 1) {
			add(RIGHT);
		}
	}

	public static boolean down(int button) {
		return button >= 0 && button < DOWN.length && DOWN[button];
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
