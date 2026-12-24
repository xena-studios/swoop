package com.swoopclient.common.social;

import com.swoopclient.common.cosmetics.RemoteCosmetics;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The friends list as the bridge last described it. Not thread-safe: used from the client thread. */
public final class Friends {
	private final Map<UUID, Friend> friends = new LinkedHashMap<UUID, Friend>();
	private Friend me;
	private UUID myUuid;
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
			myUuid = me == null ? null : RemoteCosmetics.uuid(me.uuid());
			replace(e.friendList());
			break;
		case FRIENDS:
			replace(e.friendList());
			break;
		case PRESENCE:
			Friend f = e.friend();
			Friend old = get(f.uuid());
			String name = f.name() != null ? f.name() : old == null ? null : old.name();
			friends.put(RemoteCosmetics.uuid(f.uuid()), new Friend(f.uuid(), name, f.state(), f.server()));
			break;
		case MESSAGE:
			if (e.from() != null) {
				Friend sender = get(e.from());
				String n = e.name() != null && !e.name().isEmpty() ? e.name() : sender != null && sender.name() != null ? sender.name() : "A friend";
				lastMessage = new Message(e.from(), n, FriendToasts.truncate(e.text()));
			}
			break;
		case SIGNED_OUT:
			me = null;
			myUuid = null;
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
			friends.put(RemoteCosmetics.uuid(f.uuid()), f);
		}
	}

	/** Who is signed in to Swoop in the launcher, or null. */
	public Friend me() {
		return me;
	}

	/** Whether this is who is signed in to Swoop in the launcher. */
	public boolean isMe(UUID uuid) {
		return uuid != null && uuid.equals(myUuid);
	}

	public boolean isFriend(UUID uuid) {
		return friends.containsKey(uuid);
	}

	/** A friend by UUID, or null. */
	public Friend get(String uuid) {
		return friends.get(RemoteCosmetics.uuid(uuid));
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
