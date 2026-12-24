package com.swoopclient.common.serverapi;

import java.util.ArrayList;
import java.util.List;

/**
 * Notices waiting for room in the corner, and what a server's rules say there. Each version draws
 * them its own way; how many show, how wide they are and what they say is the same everywhere.
 */
public final class NoticeQueue {
	/** Most notices on screen at once. */
	public static final int MAX_SHOWING = 3;
	/** Most waiting for room; a server sending notices in a loop gets the rest dropped. */
	static final int MAX_WAITING = 5;
	/** Lines of text a notice shows; the rest is cut with "..". */
	public static final int MAX_LINES = 4;
	/** Width in GUI pixels, by its text. */
	public static final int WIDTH_MIN = 160;
	public static final int WIDTH_MAX = 220;
	/** Servers often send several policies at once (Swoop, Badlion, Apollo): wait for them to settle. */
	static final long POLICY_SETTLE_MS = 800;

	/** A notice to show. */
	public static final class Notice {
		public final String title;
		public final String text;
		public final long millis;
		/** What a click on it does, or null. */
		public final Runnable onClick;

		Notice(String title, String text, long millis, Runnable onClick) {
			this.title = title;
			this.text = text;
			this.millis = Math.max(1000, millis);
			this.onClick = onClick;
		}
	}

	private final List<Notice> waiting = new ArrayList<Notice>();
	private List<String> policy;
	private long policyAt;
	private boolean anythingBlocked;

	public synchronized void add(String title, String text, long millis, Runnable onClick) {
		if (waiting.size() < MAX_WAITING) {
			waiting.add(new Notice(title, text, millis, onClick));
		}
	}

	/** The modules a server turned off changed; {@code names} are the ones now off. */
	public synchronized void policy(List<String> names, long nowMs) {
		policy = new ArrayList<String>(names);
		policyAt = nowMs + POLICY_SETTLE_MS;
	}

	/** Left the server, or joined another. */
	public synchronized void clear() {
		waiting.clear();
		policy = null;
		anythingBlocked = false;
	}

	/** The next notice to show while {@code showing} are up, or null. {@code nowMs}: the clock {@link #policy} got. */
	public synchronized Notice next(int showing, long nowMs) {
		if (policy != null && nowMs >= policyAt) {
			if (waiting.size() >= MAX_WAITING) {
				waiting.remove(waiting.size() - 1); // what the server turned off matters more than its last notice
			}
			if (!policy.isEmpty()) {
				add("This server turned off", join(policy), 6000, null);
			} else if (anythingBlocked) {
				add("Server rules changed", "All Swoop modules are allowed again", 4000, null);
			}
			anythingBlocked = !policy.isEmpty();
			policy = null;
		}
		return showing >= MAX_SHOWING || waiting.isEmpty() ? null : waiting.remove(0);
	}

	private static String join(List<String> names) {
		StringBuilder sb = new StringBuilder();
		for (int i = 0; i < names.size(); i++) {
			sb.append(i == 0 ? "" : ", ").append(names.get(i));
		}
		return sb.toString();
	}
}
