package com.swoopclient.mc.serverapi;

import com.swoopclient.mc.gui.UiText;
import com.swoopclient.common.Brand;
import com.swoopclient.common.serverapi.NoticeQueue;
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
	/** Gap kept free at the screen's left edge when a notice is as wide as the screen allows. */
	private static final int EDGE = 4;
	/** Waiting for the next client tick (notices can arrive on the network thread), and for room. */
	private static final NoticeQueue QUEUE = new NoticeQueue();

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
		Toast(NoticeQueue.Notice n, int screenWidth) {
			String title = n.title;
			String text = n.text;
			int max = Math.max(60, Math.min(NoticeQueue.WIDTH_MAX, screenWidth - EDGE));
			int min = Math.min(NoticeQueue.WIDTH_MIN, max);
			this.w = Math.max(min, Math.min(max, Math.max(UiText.width(title), UiText.width(text)) + 18));
			this.title = UiText.width(title) > w - 16 ? Mc.trimToWidth(title, w - 16 - UiText.width("..")) + ".." : title;
			this.text = text;
			this.duration = n.millis;
			this.onClick = n.onClick;
			List<String> wrapped = text.isEmpty() ? new ArrayList<String>() : wrap(text, w - 18);
			// One slot before 1.19.4 (VanillaToast.MAX_HEIGHT): the title and one line, the rest cut.
			if (VanillaToast.MAX_HEIGHT <= 32 && wrapped.size() > 1) {
				String first = wrapped.get(0) + " " + wrapped.get(1);
				wrapped = new ArrayList<String>();
				wrapped.add(Mc.trimToWidth(first, w - 18 - UiText.width("..")) + "..");
			} else if (wrapped.size() > NoticeQueue.MAX_LINES) {
				String last = wrapped.get(NoticeQueue.MAX_LINES - 1) + " " + wrapped.get(NoticeQueue.MAX_LINES);
				wrapped = new ArrayList<String>(wrapped.subList(0, NoticeQueue.MAX_LINES - 1));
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

	public static void show(String title, String text, long durationMs) {
		show(title, text, durationMs, null);
	}

	/** A notice that does {@code onClick} (on the client thread) when it's clicked. */
	public static void show(String title, String text, long durationMs, Runnable onClick) {
		QUEUE.add(title, text, durationMs, onClick);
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
	static void policy(List<String> names) {
		QUEUE.policy(names, System.currentTimeMillis());
	}

	/** Left the server (or joined another): drop waiting notices and take Swoop's off the screen. */
	static synchronized void clear() {
		QUEUE.clear();
		VanillaToast.cancelAll();
	}

	/** Every client tick: hands new notices to the game's toast list. */
	public static synchronized void tick() {
		// The game's list has no limit of its own.
		for (NoticeQueue.Notice n; (n = QUEUE.next(VanillaToast.live(), System.currentTimeMillis())) != null; ) {
			Toast t = new Toast(n, Mc.guiWidth());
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
		// The text sits in the middle of the box, whatever its height.
		int tall = (t.title.isEmpty() ? 0 : Draw.lineHeight() + 2) + lines.size() * (Draw.lineHeight() + 1) - 3;
		int ty = y + (h - 2 - tall) / 2;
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
}
