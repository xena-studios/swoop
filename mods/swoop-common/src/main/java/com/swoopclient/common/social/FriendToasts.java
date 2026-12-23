package com.swoopclient.common.social;

import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

/**
 * Which bridge events become toasts (docs/core-social.md, "The Java side"): a friend coming
 * online, joining a server (when they share it), a message and an invite. Nothing from the
 * {@code welcome} snapshot or a new friends list; at most one presence toast per friend a
 * minute; at most {@value #MAX_QUEUED} waiting, presence toasts dropped first. Pure: no threads,
 * no clock of its own.
 */
public final class FriendToasts {
	public static final int MAX_QUEUED = 5;
	public static final long PRESENCE_EVERY_MS = 60 * 1000;
	public static final int MAX_MESSAGE = 120;

	/** The last known presence of each friend. */
	private final Map<String, Friend> known = new HashMap<String, Friend>();
	/** When each friend last made a presence toast. */
	private final Map<String, Long> lastPresenceToast = new HashMap<String, Long>();
	private final ArrayDeque<Toast> queue = new ArrayDeque<Toast>();

	/** Takes an event in; queues the toast it makes, if any, and returns it (or null). */
	public Toast accept(SocialEvent e, long nowMs) {
		switch (e.type()) {
		case WELCOME:
		case FRIENDS:
			known.clear();
			for (Friend f : e.friendList()) {
				known.put(f.uuid(), f);
			}
			return null;
		case SIGNED_OUT:
			known.clear();
			queue.clear();
			return null;
		case PRESENCE:
			return add(presence(e.friend(), nowMs));
		case MESSAGE:
			return add(new Toast(Toast.Kind.MESSAGE, name(e.name(), e.from()), truncate(e.text()), e.from(), null));
		case INVITE:
			return add(new Toast(Toast.Kind.INVITE, name(e.name(), e.from()) + " invited you", e.server(), e.from(),
					e.id()));
		default:
			return null;
		}
	}

	/** A toast made by the mod itself (an invite that couldn't be accepted). */
	public void notice(String title, String body) {
		add(new Toast(Toast.Kind.NOTICE, title, body, null, null));
	}

	/** The next toast to show, or null. */
	public Toast poll() {
		return queue.poll();
	}

	public int size() {
		return queue.size();
	}

	private Toast presence(Friend now, long nowMs) {
		Friend before = known.get(now.uuid());
		String name = now.name() != null ? now.name() : before == null ? null : before.name();
		known.put(now.uuid(), new Friend(now.uuid(), name, now.state(), now.server()));
		boolean wasOnline = before != null && before.online();
		Toast t = null;
		if (now.online() && !wasOnline) {
			t = now.server() != null ? joined(name, now) : new Toast(Toast.Kind.ONLINE, name(name, now.uuid()) + " is online", null, now.uuid(), null);
		} else if (now.online() && now.server() != null && !now.server().equals(before.server())) {
			t = joined(name, now);
		}
		if (t == null) {
			return null;
		}
		Long last = lastPresenceToast.get(now.uuid());
		if (last != null && nowMs - last < PRESENCE_EVERY_MS && nowMs >= last) {
			return null;
		}
		lastPresenceToast.put(now.uuid(), nowMs);
		return t;
	}

	private static Toast joined(String name, Friend f) {
		return new Toast(Toast.Kind.JOINED, name(name, f.uuid()) + " joined " + f.server(), null, f.uuid(), null);
	}

	private Toast add(Toast t) {
		if (t == null) {
			return null;
		}
		queue.add(t);
		while (queue.size() > MAX_QUEUED) {
			boolean dropped = false;
			for (Iterator<Toast> it = queue.iterator(); it.hasNext();) {
				if (it.next().presence()) {
					it.remove();
					dropped = true;
					break;
				}
			}
			if (!dropped) {
				queue.poll();
			}
		}
		return t;
	}

	private static String name(String name, String uuid) {
		return name != null && !name.isEmpty() ? name : "A friend";
	}

	/**
	 * The line under an invite toast's title. {@code cursor}: a screen with a pointer is open (the
	 * toast can be clicked now); {@code key}: the accept key's name, or null when it has none.
	 */
	public static String inviteLine(String server, boolean cursor, String key) {
		String where = server == null || server.isEmpty() ? "their server" : server;
		if (cursor) {
			return "Click to join " + where;
		}
		return key != null ? "Press " + key + " to join " + where : "Open chat and click to join " + where;
	}

	static String truncate(String text) {
		if (text == null) {
			return "";
		}
		String t = text.replace('\n', ' ').replace('\r', ' ').trim();
		return t.length() <= MAX_MESSAGE ? t : t.substring(0, MAX_MESSAGE - 3).trim() + "...";
	}
}
