package com.swoopclient.common.social;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The friends list as the bridge last described it. Not thread-safe: used from the client thread. */
public final class Friends {
	private final Map<String, Friend> friends = new LinkedHashMap<String, Friend>();
	private Friend me;
	private Message lastMessage;

	/** A friend's message, as the Friends screen shows it for a reply. Immutable. */
	public static final class Message {
		private final String from;
		private final String name;
		private final String text;

		Message(String from, String name, String text) {
			this.from = from;
			this.name = name;
			this.text = text;
		}

		/** The friend's UUID (what {@link SwoopSocial#reply} takes). */
		public String from() {
			return from;
		}

		/** Their name ("A friend" when the launcher didn't know it). */
		public String name() {
			return name;
		}

		/** One line, at most {@value FriendToasts#MAX_MESSAGE} characters. */
		public String text() {
			return text;
		}
	}

	/** Applies a bridge event; messages and invites don't change the list. */
	public void apply(SocialEvent e) {
		switch (e.type()) {
		case WELCOME:
			me = e.me();
			replace(e.friendList());
			break;
		case FRIENDS:
			replace(e.friendList());
			break;
		case PRESENCE:
			Friend f = e.friend();
			Friend old = friends.get(f.uuid());
			String name = f.name() != null ? f.name() : old == null ? null : old.name();
			friends.put(f.uuid(), new Friend(f.uuid(), name, f.state(), f.server()));
			break;
		case MESSAGE:
			if (e.from() != null) {
				Friend sender = friends.get(e.from());
				String n = e.name() != null && !e.name().isEmpty() ? e.name() : sender != null && sender.name() != null ? sender.name() : "A friend";
				lastMessage = new Message(e.from(), n, FriendToasts.truncate(e.text()));
			}
			break;
		case SIGNED_OUT:
			me = null;
			friends.clear();
			lastMessage = null;
			break;
		default:
			break;
		}
	}

	private void replace(List<Friend> list) {
		friends.clear();
		for (Friend f : list) {
			friends.put(f.uuid(), f);
		}
	}

	/** Who is signed in to Swoop in the launcher, or null. */
	public Friend me() {
		return me;
	}

	public boolean isFriend(String uuid) {
		String u = SocialEvent.uuid(uuid);
		return u != null && friends.containsKey(u);
	}

	/** A friend by UUID, or null. */
	public Friend get(String uuid) {
		String u = SocialEvent.uuid(uuid);
		return u == null ? null : friends.get(u);
	}

	/** The last message a friend sent while the game ran, or null. */
	public Message lastMessage() {
		return lastMessage;
	}

	/** Friends who are online: in a game first, then in the launcher, each by name. */
	public List<Friend> online() {
		List<Friend> out = new ArrayList<Friend>();
		for (Friend f : friends.values()) {
			if (f.online()) {
				out.add(f);
			}
		}
		Collections.sort(out, new java.util.Comparator<Friend>() {
			@Override
			public int compare(Friend a, Friend b) {
				boolean ga = Friend.IN_GAME.equals(a.state());
				boolean gb = Friend.IN_GAME.equals(b.state());
				if (ga != gb) {
					return ga ? -1 : 1;
				}
				return String.CASE_INSENSITIVE_ORDER.compare(a.name() == null ? "" : a.name(), b.name() == null ? "" : b.name());
			}
		});
		return out;
	}

	/** Every friend, in the launcher's order. */
	public List<Friend> all() {
		return Collections.unmodifiableList(new ArrayList<Friend>(friends.values()));
	}
}
