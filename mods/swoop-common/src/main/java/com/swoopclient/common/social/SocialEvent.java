package com.swoopclient.common.social;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.swoopclient.common.cosmetics.RemoteCosmetics;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Something the launcher sent over the bridge (docs/core-social.md, "Protocol"): the
 * {@code welcome} snapshot, a new friends list, a friend's presence, a message, an invite, an emote, or
 * signing out. Answers to the game's own requests ({@code result}, {@code join}) are handled by
 * {@link BridgeClient} and never become events.
 */
public final class SocialEvent {
	public enum Type {
		WELCOME, FRIENDS, PRESENCE, MESSAGE, INVITE, EMOTE, SIGNED_OUT
	}

	private final Type type;
	private final Friend me;
	private final List<Friend> friends;
	private final Friend friend;
	private final String id;
	private final String from;
	private final String name;
	private final String text;
	private final String server;
	private final long at;

	private SocialEvent(Type type, Friend me, List<Friend> friends, Friend friend, String id, String from,
			String name, String text, String server, long at) {
		this.type = type;
		this.me = me;
		this.friends = friends == null ? Collections.<Friend>emptyList() : Collections.unmodifiableList(friends);
		this.friend = friend;
		this.id = id;
		this.from = from;
		this.name = name;
		this.text = text;
		this.server = server;
		this.at = at;
	}

	public static SocialEvent welcome(Friend me, List<Friend> friends) {
		return new SocialEvent(Type.WELCOME, me, friends, null, null, null, null, null, null, 0);
	}

	public static SocialEvent friends(List<Friend> friends) {
		return new SocialEvent(Type.FRIENDS, null, friends, null, null, null, null, null, null, 0);
	}

	public static SocialEvent presence(Friend friend) {
		return new SocialEvent(Type.PRESENCE, null, null, friend, null, friend.uuid(), friend.name(), null,
				friend.server(), 0);
	}

	public static SocialEvent message(String id, String from, String name, String text, long at) {
		return new SocialEvent(Type.MESSAGE, null, null, null, id, from, name, text, null, at);
	}

	public static SocialEvent invite(String id, String from, String name, String server, long at) {
		return new SocialEvent(Type.INVITE, null, null, null, id, from, name, null, server, at);
	}

	public static SocialEvent emote(String from, String id) {
		return new SocialEvent(Type.EMOTE, null, null, null, id, from, null, null, null, 0);
	}

	public static SocialEvent signedOut() {
		return new SocialEvent(Type.SIGNED_OUT, null, null, null, null, null, null, null, null, 0);
	}

	/** A line from the launcher as an event; null for answers, unknown types and bad lines. */
	public static SocialEvent parse(JsonObject o) {
		String type = str(o.get("type"));
		if (type == null) {
			return null;
		}
		if (type.equals("welcome")) {
			Friend me = null;
			JsonElement m = o.get("me");
			if (m != null && m.isJsonObject()) {
				me = friend(m.getAsJsonObject(), Friend.ONLINE);
			}
			return welcome(me, friendList(o.get("friends")));
		}
		if (type.equals("friends")) {
			return friends(friendList(o.get("friends")));
		}
		if (type.equals("presence")) {
			Friend f = friend(o, null);
			return f == null ? null : presence(f);
		}
		if (type.equals("message")) {
			String from = uuid(str(o.get("from")));
			String text = str(o.get("text"));
			return from == null || text == null ? null
					: message(str(o.get("id")), from, str(o.get("name")), text, num(o.get("at")));
		}
		if (type.equals("invite")) {
			String id = str(o.get("id"));
			String from = uuid(str(o.get("from")));
			return id == null || from == null ? null
					: invite(id, from, str(o.get("name")), str(o.get("server")), num(o.get("at")));
		}
		if (type.equals("emote")) {
			String id = str(o.get("id"));
			String from = uuid(str(o.get("uuid")));
			return id == null || from == null ? null : emote(from, id);
		}
		if (type.equals("signed_out")) {
			return signedOut();
		}
		return null;
	}

	private static List<Friend> friendList(JsonElement e) {
		List<Friend> out = new ArrayList<Friend>();
		if (e == null || !e.isJsonArray()) {
			return out;
		}
		JsonArray a = e.getAsJsonArray();
		for (JsonElement x : a) {
			if (x != null && x.isJsonObject()) {
				Friend f = friend(x.getAsJsonObject(), null);
				if (f != null) {
					out.add(f);
				}
			}
		}
		return out;
	}

	private static Friend friend(JsonObject o, String defaultState) {
		String uuid = uuid(str(o.get("uuid")));
		if (uuid == null) {
			return null;
		}
		String state = str(o.get("state"));
		return new Friend(uuid, str(o.get("name")), state == null ? defaultState : state, str(o.get("server")));
	}

	static String uuid(String s) {
		return RemoteCosmetics.canonical(s);
	}

	static String str(JsonElement e) {
		if (e == null || !e.isJsonPrimitive() || !e.getAsJsonPrimitive().isString()) {
			return null;
		}
		String s = e.getAsString();
		return s.isEmpty() ? null : s;
	}

	private static long num(JsonElement e) {
		try {
			return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isNumber() ? e.getAsLong() : 0;
		} catch (RuntimeException ex) {
			return 0;
		}
	}

	public Type type() {
		return type;
	}

	/** {@code welcome}: who is signed in, or null when nobody is. */
	public Friend me() {
		return me;
	}

	/** {@code welcome} and {@code friends}: the whole list. */
	public List<Friend> friendList() {
		return friends;
	}

	/** {@code presence}: the friend as they are now. */
	public Friend friend() {
		return friend;
	}

	/** {@code message}, {@code invite} and {@code emote}: its id. */
	public String id() {
		return id;
	}

	/** {@code presence}, {@code message}, {@code invite} and {@code emote}: the friend's UUID. */
	public String from() {
		return from;
	}

	/** The friend's name, when the launcher knew it. */
	public String name() {
		return name;
	}

	/** {@code message}: the text. */
	public String text() {
		return text;
	}

	/** {@code invite}: the server; {@code presence}: the server they're on. */
	public String server() {
		return server;
	}

	/** Unix seconds ({@code message}, {@code invite}). */
	public long at() {
		return at;
	}
}
