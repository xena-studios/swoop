package com.swoopclient.mc.serverapi;

import com.swoopclient.mc.gui.UiText;
import com.swoopclient.common.Brand;
import com.swoopclient.common.motion.Ease;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.Theme;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;

import java.util.ArrayList;
import java.util.List;

/**
 * Small notices in the top-right corner: what a server turned off, server notifications and
 * friend toasts. Swoop style in the Swoop theme, a plain vanilla-like box in Classic. A toast
 * shown with a click action can be clicked wherever a pointer is up (chat, the pause menu, an
 * inventory): {@link #click}.
 */
public final class Toasts {
	private static final int MAX_VISIBLE = 3;
	/** Most toasts waiting or showing; a server sending notices in a loop gets the rest dropped. */
	private static final int MAX_QUEUED = 5;
	/** Lines of text a toast shows; the rest is cut with "..". */
	private static final int MAX_LINES = 4;
	private static final int WIDTH_MIN = 120;
	private static final int WIDTH_MAX = 200;
	/** In: a soft, unhurried slide. Out: quicker, the way it came. */
	private static final long SLIDE_MS = Motion.TOAST;
	private static final long LEAVE_MS = 220;
	/** Servers often send several policies at once (Swoop, Badlion, Apollo): wait for them to settle. */
	private static final long POLICY_SETTLE_MS = 800;

	private static final List<Toast> TOASTS = new ArrayList<Toast>();
	private static List<String> pendingPolicy;
	private static long pendingPolicyAt;
	private static boolean anythingBlocked;

	private Toasts() {
	}

	private static final class Toast {
		final String title;
		final String text;
		/** When it appeared, on the motion clock (nanos). */
		final long start;
		final long duration;
		/** What a click on it does, or null. */
		final Runnable onClick;
		/** Where it was drawn last frame (x, y, w, h); w is 0 until then. */
		final int[] drawn = new int[4];
		/** Clicked: it leaves early (the time it was clicked, on the motion clock), or 0. */
		long ended;
		/** Its place in the stack: glides up when a toast above leaves. NaN until first drawn. */
		final Tween top = new Tween(Float.NaN);
		/** The text wrapped to {@link #w} in the font as it was then (kept between frames). */
		List<String> lines;
		/** The toast's width for that font (measured once, not every frame). */
		int w = -1;
		boolean wrapUnicode;

		Toast(String title, String text, long duration, Runnable onClick) {
			this.title = title;
			this.text = text;
			this.start = Motion.nanos();
			this.duration = duration;
			this.onClick = onClick;
		}

		/** How long it shows: its duration, or until it was clicked. */
		long shownFor() {
			return ended == 0 ? duration : Math.min(duration, (long) ((ended - start) / 1000000L));
		}
	}

	public static synchronized void show(String title, String text, long durationMs) {
		show(title, text, durationMs, null);
	}

	/** A toast that does {@code onClick} (on the client thread) when it's clicked. */
	public static synchronized void show(String title, String text, long durationMs, Runnable onClick) {
		if (TOASTS.size() < MAX_QUEUED) {
			TOASTS.add(new Toast(title, text, Math.max(1000, durationMs), onClick));
		}
	}

	/**
	 * A left click at ({@code x}, {@code y}) in GUI pixels, with a screen open: runs the action of
	 * the clickable toast there and takes it away. Returns whether a toast took the click.
	 */
	public static boolean click(int x, int y) {
		Runnable action = null;
		synchronized (Toasts.class) {
			for (int i = 0; i < Math.min(MAX_VISIBLE, TOASTS.size()); i++) {
				Toast t = TOASTS.get(i);
				int[] r = t.drawn;
				if (t.onClick != null && t.ended == 0 && r[2] > 0 && x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3]) {
					t.ended = Motion.nanos();
					action = t.onClick;
					break;
				}
			}
		}
		if (action != null) {
			action.run();
			return true;
		}
		return false;
	}

	/** The middle of the clickable toast on screen with this title (x, y), or null. For the dev walks. */
	public static synchronized int[] clickTarget(String title) {
		for (int i = 0; i < Math.min(MAX_VISIBLE, TOASTS.size()); i++) {
			Toast t = TOASTS.get(i);
			if (t.onClick != null && t.ended == 0 && t.drawn[2] > 0 && t.title.equals(title)) {
				return new int[] {t.drawn[0] + t.drawn[2] / 2, t.drawn[1] + t.drawn[3] / 2};
			}
		}
		return null;
	}

	/** The modules a server turned off changed; {@code names} are the ones now off. */
	static synchronized void policy(List<String> names) {
		pendingPolicy = new ArrayList<String>(names);
		pendingPolicyAt = MinecraftClient.getTime() + POLICY_SETTLE_MS;
	}

	static synchronized void clear() {
		TOASTS.clear();
		pendingPolicy = null;
		anythingBlocked = false;
	}

	public static synchronized void render(MinecraftClient client) {
		long now = MinecraftClient.getTime();
		if (pendingPolicy != null && now >= pendingPolicyAt) {
			if (TOASTS.size() >= MAX_QUEUED) {
				TOASTS.remove(TOASTS.size() - 1); // what the server turned off matters more than its last notice
			}
			if (!pendingPolicy.isEmpty()) {
				show("This server turned off", join(pendingPolicy), 6000);
			} else if (anythingBlocked) {
				show("Server rules changed", "All Swoop modules are allowed again", 4000);
			}
			anythingBlocked = !pendingPolicy.isEmpty();
			pendingPolicy = null;
		}
		for (int i = TOASTS.size() - 1; i >= 0; i--) {
			if (Motion.millisSince(TOASTS.get(i).start) > TOASTS.get(i).shownFor() + LEAVE_MS) {
				TOASTS.remove(i);
			}
		}
		if (TOASTS.isEmpty()) {
			return;
		}
		TextRenderer font = client.textRenderer;
		int screenW = Draw.window(client).getWidth();
		//? if >=1.12 {
		/*int y = 4 + VanillaToasts.bottom(); // below 1.12's own toasts (advancements, recipes, hints)
		*///?} else {
		int y = achievementShowing(client) ? 36 : 4;
		//?}
		for (int i = 0; i < Math.min(MAX_VISIBLE, TOASTS.size()); i++) {
			Toast t = TOASTS.get(i);
			if (Float.isNaN(t.top.target())) {
				t.top.snap(y);
			} else {
				t.top.animateTo(y, Motion.MEDIUM, Tween.Curve.IN_OUT);
			}
			y += draw(font, t, screenW, Math.round(t.top.get()), now) + 4;
		}
	}

	/** Draws one toast with its top at {@code y}; returns its height. */
	private static int draw(TextRenderer font, Toast t, int screenW, int y, long now) {
		if (t.lines == null || t.wrapUnicode != font.isUnicode()) {
			int w = Math.max(WIDTH_MIN, Math.min(WIDTH_MAX, Math.max(UiText.width(font, t.title), UiText.width(font, t.text)) + 18));
			List<String> lines = t.text.isEmpty() ? new ArrayList<String>() : new ArrayList<String>(font.wrapLines(t.text, w - 18));
			if (lines.size() > MAX_LINES) {
				String last = lines.get(MAX_LINES - 1) + " " + lines.get(MAX_LINES);
				lines = new ArrayList<String>(lines.subList(0, MAX_LINES - 1));
				lines.add(font.trimToWidth(last, w - 18 - UiText.width(font, "..")) + "..");
			}
			t.lines = lines;
			t.w = w;
			t.wrapUnicode = font.isUnicode();
		}
		int w = t.w;
		List<String> lines = t.lines;
		int h = 8 + (t.title.isEmpty() ? 0 : font.fontHeight + 2) + lines.size() * (font.fontHeight + 1) + 6;

		// Slide in from the right while fading up, and back out the same way at the end.
		long age = (long) Motion.millisSince(t.start);
		long until = t.shownFor();
		float shown;
		if (Motion.reduced()) {
			shown = age < until ? 1 : 0;
		} else {
			float in = Ease.out(age / (float) SLIDE_MS);
			float out = Ease.out((age - until) / (float) LEAVE_MS);
			shown = in * (1f - out);
		}
		int left = screenW - 4 - w + Math.round((1f - shown) * (w * 0.6f + 4));
		t.drawn[0] = left;
		t.drawn[1] = y;
		t.drawn[2] = shown > 0.5f ? w : 0; // half in (or half gone): not clickable yet (or any more)
		t.drawn[3] = h;
		Draw.pushAlpha(shown);
		try {
			drawBody(font, t, lines, left, y, w, h);
		} finally {
			Draw.popAlpha();
		}
		return h;
	}

	private static void drawBody(TextRenderer font, Toast t, List<String> lines, int left, int y, int w, int h) {

		boolean swoop = Theme.swoop();
		if (swoop) {
			Draw.block(left, y, w, h, 2, Brand.RAISED, Brand.EDGE);
			Draw.rect(left + 3, y + 4, 2, h - 10, Brand.ACCENT);
		} else {
			Draw.rect(left, y, w, h - 2, 0xC0101010);
		}
		int tx = left + (swoop ? 10 : 6);
		int ty = y + 5;
		if (!t.title.isEmpty()) {
			UiText.text(font, t.title, tx, ty, swoop ? Brand.ACCENT : 0xFFFFFF55, true);
			ty += font.fontHeight + 2;
		}
		for (int i = 0; i < lines.size(); i++) {
			UiText.text(font, lines.get(i), tx, ty, swoop ? Brand.TEXT_MUTED : 0xFFFFFFFF, true);
			ty += font.fontHeight + 1;
		}
	}

	/** Vanilla's achievement popup (also the "Press E to open your inventory" tip) owns the top-right corner. */
	private static boolean achievementShowing(MinecraftClient client) {
		//? if >=1.12 || <1.8 {
		/*return false; // 1.12 has no achievement popup (its toast manager draws its own toasts), 1.7 isn't checked
		*///?} else {
		if (client.notification == null || client.player == null) {
			return false;
		}
		com.swoopclient.mc.serverapi.mixin.AchievementNotificationAccessor a = (com.swoopclient.mc.serverapi.mixin.AchievementNotificationAccessor) client.notification;
		long time = a.swoop$time();
		if (time == 0) {
			return false;
		}
		long age = MinecraftClient.getTime() - time;
		return a.swoop$permanent() || (age >= 0 && age <= 3000);
		//?}
	}

	private static String join(List<String> names) {
		StringBuilder sb = new StringBuilder();
		for (int i = 0; i < names.size(); i++) {
			sb.append(i == 0 ? "" : ", ").append(names.get(i));
		}
		return sb.toString();
	}
}
