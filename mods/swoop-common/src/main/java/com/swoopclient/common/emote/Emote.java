package com.swoopclient.common.emote;

/**
 * The emotes (docs/core-social.md, "Emotes"): short poses for the head, arms and legs. Rotations
 * only, so capes, wings, armour and held items follow by themselves. Angles are the game's model
 * angles in radians: an arm's x swings it forward when negative, and its z lifts it sideways (the
 * right arm outwards when positive, the left when negative).
 */
public enum Emote {
	WAVE("wave", "Wave", 2.4f) {
		@Override
		void pose(float t, float[] p) {
			p[RIGHT_ARM_X] = 0f;
			p[RIGHT_ARM_Y] = 0f;
			p[RIGHT_ARM_Z] = 2.6f + 0.3f * sin(t * 9f);
		}
	},
	CLAP("clap", "Clap", 2.6f) {
		@Override
		void pose(float t, float[] p) {
			float open = 0.32f + 0.32f * sin(t * 16f);
			p[RIGHT_ARM_X] = p[LEFT_ARM_X] = -1.35f;
			p[RIGHT_ARM_Y] = -0.55f + open;
			p[LEFT_ARM_Y] = 0.55f - open;
			p[RIGHT_ARM_Z] = p[LEFT_ARM_Z] = 0f;
		}
	},
	POINT("point", "Point", 2.4f) {
		@Override
		void pose(float t, float[] p) {
			p[RIGHT_ARM_X] = -HALF_PI + p[HEAD_X];
			p[RIGHT_ARM_Y] = p[HEAD_Y] - 0.1f;
			p[RIGHT_ARM_Z] = 0f;
		}
	},
	FACEPALM("facepalm", "Facepalm", 2.8f) {
		@Override
		void pose(float t, float[] p) {
			p[HEAD_X] += 0.35f;
			p[HEAD_Y] += 0.12f * sin(t * 5f);
			p[RIGHT_ARM_X] = -2.2f;
			p[RIGHT_ARM_Y] = -0.85f;
			p[RIGHT_ARM_Z] = 0f;
		}
	},
	SHRUG("shrug", "Shrug", 1.8f) {
		@Override
		void pose(float t, float[] p) {
			p[HEAD_X] -= 0.12f;
			p[RIGHT_ARM_X] = p[LEFT_ARM_X] = -0.75f;
			p[RIGHT_ARM_Y] = 0.8f;
			p[LEFT_ARM_Y] = -0.8f;
			p[RIGHT_ARM_Z] = 0.35f;
			p[LEFT_ARM_Z] = -0.35f;
		}
	},
	CHEER("cheer", "Cheer", 2.6f) {
		@Override
		void pose(float t, float[] p) {
			float pump = 0.3f * sin(t * 11f);
			p[HEAD_X] -= 0.2f;
			p[RIGHT_ARM_X] = p[LEFT_ARM_X] = -2.8f + pump;
			p[RIGHT_ARM_Y] = p[LEFT_ARM_Y] = 0f;
			p[RIGHT_ARM_Z] = -0.3f;
			p[LEFT_ARM_Z] = 0.3f;
		}
	},
	SALUTE("salute", "Salute", 2.2f) {
		@Override
		void pose(float t, float[] p) {
			p[RIGHT_ARM_X] = -2.55f;
			p[RIGHT_ARM_Y] = -0.6f;
			p[RIGHT_ARM_Z] = 0f;
			p[LEFT_ARM_X] = p[LEFT_ARM_Y] = p[LEFT_ARM_Z] = 0f;
		}
	},
	DANCE("dance", "Dance", 8f) {
		@Override
		void pose(float t, float[] p) {
			float beat = sin(t * 7f);
			p[HEAD_Y] += 0.25f * sin(t * 3.5f);
			p[HEAD_X] += 0.1f * beat;
			p[RIGHT_ARM_X] = -1.6f + 0.9f * beat;
			p[LEFT_ARM_X] = -1.6f - 0.9f * beat;
			p[RIGHT_ARM_Y] = p[LEFT_ARM_Y] = 0f;
			p[RIGHT_ARM_Z] = 0.25f;
			p[LEFT_ARM_Z] = -0.25f;
			p[RIGHT_LEG_X] = 0.45f * beat;
			p[LEFT_LEG_X] = -0.45f * beat;
		}
	};

	/** Where each angle is in a pose. */
	public static final int HEAD_X = 0, HEAD_Y = 1, RIGHT_ARM_X = 2, RIGHT_ARM_Y = 3, RIGHT_ARM_Z = 4, LEFT_ARM_X = 5,
			LEFT_ARM_Y = 6, LEFT_ARM_Z = 7, RIGHT_LEG_X = 8, LEFT_LEG_X = 9, ANGLES = 10;
	private static final float HALF_PI = (float) (Math.PI / 2);
	private static final Emote[] ALL = values();

	private final String id;
	private final String label;
	private final long millis;

	Emote(String id, String label, float seconds) {
		this.id = id;
		this.label = label;
		this.millis = (long) (seconds * 1000f);
	}

	/** Moves the angles that this emote uses, {@code t} seconds in; the others stay as the game set them. */
	abstract void pose(float t, float[] p);

	/** The name sent to friends. Never change one that shipped. */
	public String id() {
		return id;
	}

	public String label() {
		return label;
	}

	public long millis() {
		return millis;
	}

	/** The emote with this id, or null (a newer version's). */
	public static Emote byId(String id) {
		for (Emote e : ALL) {
			if (e.id.equals(id)) {
				return e;
			}
		}
		return null;
	}

	private static float sin(float a) {
		return (float) Math.sin(a);
	}
}
