package com.swoopclient.mc.serverapi;

import com.swoopclient.mc.gui.UiText;
import com.swoopclient.common.Brand;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.VanillaToast;

import java.util.ArrayList;
import java.util.List;

/**
 * Small notices: what a server turned off, server notifications and friend toasts. They go
 * through the game's own toast list (top right, stacked with vanilla and other mods' toasts).
 * Swoop style in the Swoop theme, a plain vanilla-like box in Classic. A notice shown with a
 * click action can be clicked wherever a pointer is up (chat, the pause menu, an inventory):
 * {@link #click}.
 */
public final class Toasts {
	private static final int WIDTH_MIN = 160;
	private static final int WIDTH_MAX = 220;
	/** Servers often send several policies at once (Swoop, Badlion, Apollo): wait for them to settle. */
	private static final long POLICY_SETTLE_MS = 800;

	/** Gap kept free at the screen's left edge when a notice is as wide as the screen allows. */
	private static final int EDGE = 4;
	/**
	 * Most of Swoop's notices in the game's toast list at once, and most waiting to go in.
	 * The game's list has no limit, so a server sending notices in a loop would otherwise
	 * queue them for as long as it liked; past this they're dropped.
	 */
	static final int MAX_LIVE = 5;
	/** Lines of text a notice shows; the rest is cut with "..". */
	private static final int MAX_LINES = 4;

	/** Waiting for the next client tick (notices can arrive on the network thread): title, text, duration, click. */
	private static final List<Object[]> PENDING = new ArrayList<Object[]>();
	private static List<String> pendingPolicy;
	private static long pendingPolicyAt;
	private static boolean anythingBlocked;

	private Toasts() {
	}

	private static final class Toast implements VanillaToast.Body {
		final String title;
		final String text;
		final long duration;
		/** What a click on it does, or null. */
		final Runnable onClick;
		final int w;
		final List<String> lines;
		/** Its text, kept from frame to frame while it shows. */
		final Gfx.Memo memo = new Gfx.Memo();

		/** {@code screenWidth}: the GUI width now; the notice is never wider (it would be cut off). */
		Toast(String title, String text, long duration, Runnable onClick, int screenWidth) {
			int max = Math.max(60, Math.min(WIDTH_MAX, screenWidth - EDGE));
			int min = Math.min(WIDTH_MIN, max);
			this.w = Math.max(min, Math.min(max, Math.max(UiText.width(title), UiText.width(text)) + 18));
			this.title = UiText.width(title) > w - 16 ? Mc.trimToWidth(title, w - 16 - UiText.width("..")) + ".." : title;
			this.text = text;
			this.duration = duration;
			this.onClick = onClick;
			List<String> wrapped = text.isEmpty() ? new ArrayList<String>() : wrap(text, w - 18);
			// One slot before 1.19.4 (VanillaToast.MAX_HEIGHT): the title and one line, the rest cut.
			if (VanillaToast.MAX_HEIGHT <= 32 && wrapped.size() > 1) {
				String first = wrapped.get(0) + " " + wrapped.get(1);
				wrapped = new ArrayList<String>();
				wrapped.add(Mc.trimToWidth(first, w - 18 - UiText.width("..")) + "..");
			} else if (wrapped.size() > MAX_LINES) {
				String last = wrapped.get(MAX_LINES - 1) + " " + wrapped.get(MAX_LINES);
				wrapped = new ArrayList<String>(wrapped.subList(0, MAX_LINES - 1));
				wrapped.add(Mc.trimToWidth(last, w - 18 - UiText.width("..")) + "..");
			}
			this.lines = wrapped;
		}

		@Override
		public int width() {
			return w;
		}

		@Override
		public int height() {
			return Math.min(VanillaToast.MAX_HEIGHT, Math.max(32, 8 + (title.isEmpty() ? 0 : Draw.lineHeight() + 2) + lines.size() * (Draw.lineHeight() + 1) + 6));
		}

		@Override
		public void draw() {
			Gfx.retain(memo);
			try {
				drawBody(this, lines, 0, 0, w, height());
			} finally {
				Gfx.release();
			}
		}
	}

	public static synchronized void show(String title, String text, long durationMs) {
		show(title, text, durationMs, null);
	}

	/** A notice that does {@code onClick} (on the client thread) when it's clicked. */
	public static synchronized void show(String title, String text, long durationMs, Runnable onClick) {
		if (PENDING.size() < MAX_LIVE) {
			PENDING.add(new Object[] {title, text, Math.max(1000, durationMs), onClick});
		}
	}

	/**
	 * A left click at ({@code x}, {@code y}) in GUI pixels, with a screen open (client thread):
	 * runs the action of the clickable notice there and takes it off the screen. Returns whether a
	 * notice took the click; other toasts (vanilla's, other mods') never do.
	 */
	public static boolean click(double x, double y) {
		VanillaToast vt = VanillaToast.at(x, y);
		if (vt == null || !(vt.body() instanceof Toast) || ((Toast) vt.body()).onClick == null) {
			return false;
		}
		vt.dismiss();
		((Toast) vt.body()).onClick.run();
		return true;
	}

	/** The middle of the clickable notice on screen with this title (x, y), or null. For the dev walks. */
	public static int[] clickTarget(String title) {
		for (VanillaToast vt : VanillaToast.onScreen()) {
			if (vt.body() instanceof Toast) {
				Toast t = (Toast) vt.body();
				if (t.onClick != null && t.title.equals(title)) {
					return new int[] {Math.round(vt.x() + t.w / 2f), Math.round(vt.y() + t.height() / 2f)};
				}
			}
		}
		return null;
	}

	/** The modules a server turned off changed; {@code names} are the ones now off. */
	static synchronized void policy(List<String> names) {
		pendingPolicy = new ArrayList<String>(names);
		pendingPolicyAt = System.currentTimeMillis() + POLICY_SETTLE_MS;
	}

	/** Left the server (or joined another): drop waiting notices and take Swoop's off the screen. */
	static synchronized void clear() {
		PENDING.clear();
		VanillaToast.cancelAll();
		pendingPolicy = null;
		anythingBlocked = false;
	}

	/** Every client tick: hands new notices to the game's toast list. */
	public static synchronized void tick() {
		long now = System.currentTimeMillis();
		if (pendingPolicy != null && now >= pendingPolicyAt) {
			if (PENDING.size() >= MAX_LIVE) {
				PENDING.remove(0); // what the server turned off matters more than its oldest notice
			}
			if (!pendingPolicy.isEmpty()) {
				show("This server turned off", join(pendingPolicy), 6000, null);
			} else if (anythingBlocked) {
				show("Server rules changed", "All Swoop modules are allowed again", 4000, null);
			}
			anythingBlocked = !pendingPolicy.isEmpty();
			pendingPolicy = null;
		}
		// Notices wait here (at most MAX_LIVE) while the game's list holds MAX_LIVE of Swoop's.
		int room = MAX_LIVE - VanillaToast.live();
		while (room-- > 0 && !PENDING.isEmpty()) {
			Object[] n = PENDING.remove(0);
			Toast t = new Toast((String) n[0], (String) n[1], (Long) n[2], (Runnable) n[3], Mc.guiWidth());
			VanillaToast.show(t, t.duration);
		}
	}

	private static void drawBody(Toast t, List<String> lines, int left, int y, int w, int h) {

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
			UiText.text(t.title, tx, ty, swoop ? Brand.ACCENT : 0xFFFFFF55, true);
			ty += Draw.lineHeight() + 2;
		}
		for (int i = 0; i < lines.size(); i++) {
			UiText.text(lines.get(i), tx, ty, swoop ? Brand.TEXT_MUTED : 0xFFFFFFFF, true);
			ty += Draw.lineHeight() + 1;
		}
	}

	/** Word-wrap {@code text} to lines at most {@code width} GUI pixels wide. */
	private static List<String> wrap(String text, int width) {
		List<String> out = new ArrayList<String>();
		StringBuilder line = new StringBuilder();
		for (String word : text.split(" ")) {
			String next = line.length() == 0 ? word : line + " " + word;
			if (UiText.width(next) > width && line.length() > 0) {
				out.add(line.toString());
				line = new StringBuilder(word);
			} else {
				line = new StringBuilder(next);
			}
		}
		if (line.length() > 0) {
			out.add(line.toString());
		}
		// A single word longer than the line (a long server name) is cut rather than drawn past the edge.
		for (int i = 0; i < out.size(); i++) {
			if (UiText.width(out.get(i)) > width) {
				out.set(i, Mc.trimToWidth(out.get(i), width - UiText.width("..")) + "..");
			}
		}
		return out;
	}

	private static String join(List<String> names) {
		StringBuilder sb = new StringBuilder();
		for (int i = 0; i < names.size(); i++) {
			sb.append(i == 0 ? "" : ", ").append(names.get(i));
		}
		return sb.toString();
	}
}
