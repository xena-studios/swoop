package com.swoopclient.common.social;

/** A friend toast for the mod to show in a corner (docs/core-social.md, hook 5). Immutable. */
public final class Toast {
	public enum Kind {
		/** A friend came online. */
		ONLINE,
		/** A friend joined a server. */
		JOINED,
		MESSAGE,
		/** A party invite: {@link #inviteId()} can be accepted. */
		INVITE,
		/** Something the player asked for didn't work (accepting an invite). */
		NOTICE
	}

	public static final long SHORT_MS = 5000;
	public static final long INVITE_MS = 30000;

	private final Kind kind;
	private final String title;
	private final String body;
	private final String friendUuid;
	private final String inviteId;

	public Toast(Kind kind, String title, String body, String friendUuid, String inviteId) {
		this.kind = kind;
		this.title = title;
		this.body = body;
		this.friendUuid = friendUuid;
		this.inviteId = inviteId;
	}

	public Kind kind() {
		return kind;
	}

	/** The first line ("Rook is online", "Rook invited you"). */
	public String title() {
		return title;
	}

	/** The second line, or null ("pvp.example.net", the message's text). */
	public String body() {
		return body;
	}

	/** The friend it's about (for their head), or null. */
	public String friendUuid() {
		return friendUuid;
	}

	/** For {@link Kind#INVITE}: what to pass to {@link SwoopSocial#acceptInvite}. */
	public String inviteId() {
		return inviteId;
	}

	/** How long to show it: 30 seconds for an invite, 5 for anything else. */
	public long durationMs() {
		return kind == Kind.INVITE ? INVITE_MS : SHORT_MS;
	}

	boolean presence() {
		return kind == Kind.ONLINE || kind == Kind.JOINED;
	}

	@Override
	public String toString() {
		return kind + ": " + title + (body == null ? "" : " / " + body);
	}
}
