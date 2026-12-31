package com.swoopclient.common.hud;

import com.swoopclient.common.debug.FrameLog;
import com.swoopclient.common.debug.TpsEstimator;

/**
 * The text of one {@link InfoElement}, read once a tick while it's on. The same {@code String}
 * comes back while it reads the same. Client thread only.
 */
public final class InfoReader {
	private static final long STARTED = System.nanoTime();
	/** Used memory and frame times jump about: twice a second is enough to read. */
	private static final int SLOW_TICKS = 10;

	public final InfoElement element;
	private final TextSlot text = new TextSlot();
	private final SpeedMeter speed = new SpeedMeter();
	private int wait;
	private String label;

	public InfoReader(InfoElement element) {
		this.element = element;
		this.label = element.label;
	}

	/** The label: the element's, except that Nether coordinates name where they lead. */
	public String label() {
		return label;
	}

	/** Forget what was measured; called while the element is off. */
	public void reset() {
		speed.reset();
		wait = 0;
	}

	/** The value now, or null when there's nothing to show. */
	public String read(InfoSource s) {
		if (!s.inWorld()) {
			speed.reset();
			if (element == InfoElement.TPS) {
				TpsEstimator.SERVER.reset(); // the next server starts fresh
			}
			return null;
		}
		switch (element) {
			case MEMORY:
				if (due()) {
					Runtime r = Runtime.getRuntime();
					text.of(percent(r.totalMemory() - r.freeMemory(), r.maxMemory()), "%");
				}
				return text.get();
			case LOW_FPS:
				if (due()) {
					text.of((int) Math.round(FrameLog.GAME.stats().low1Fps), " FPS");
				}
				return text.get();
			case FRAME_TIME:
				return due() ? decimal(text, FrameLog.GAME.stats().avgMs, " ms") : text.get();
			case TPS:
				double tps = TpsEstimator.SERVER.tps();
				// Nothing in your own world, or until the server has sent its time for a few seconds.
				return s.server() == null || Double.isNaN(tps) ? null : decimal(text, tps, "");
			case SESSION:
				return duration(text, (System.nanoTime() - STARTED) / 1000000000L);
			case STOPWATCH:
				return tenths(text, Stopwatch.INSTANCE.millis(System.nanoTime() / 1000000L));
			case SERVER:
				String address = s.server();
				return address == null || address.isEmpty() ? null : text.set(address);
			case ONLINE:
				return text.of(s.online());
			case WORLD_TIME:
				return worldTime(text, s.dayTime());
			case DAY:
				return text.of((int) (Math.abs(s.dayTime()) / 24000L));
			case LIGHT:
				return s.positionHidden() ? null : text.of(s.blockLight());
			case SPEED:
				return decimal(text, speed.tick(s.x(), s.z()), " b/s");
			case ROTATION:
				return s.positionHidden() ? null : rotation(text, s.yaw(), s.pitch());
			case NETHER_COORDS:
				return s.positionHidden() ? null : netherCoords(s);
			case SATURATION:
				return decimal(text, s.saturation(), "");
			case XP:
				return text.of(xpLeft(s.xpNeededForLevel(), s.xpProgress()), " XP");
			case ARROWS:
				return text.of(s.arrows());
			case HELD_ITEMS:
				int held = s.heldItems();
				return held == 0 ? null : text.of(held);
			case TOTEMS:
				return text.of(s.totems());
			case FREE_SLOTS:
				return text.of(s.freeSlots());
			default:
				return null;
		}
	}

	private boolean due() {
		if (wait-- > 0) {
			return false;
		}
		wait = SLOW_TICKS - 1;
		return true;
	}

	private String netherCoords(InfoSource s) {
		int dimension = s.dimension();
		if (dimension != 0 && dimension != -1) {
			return null;
		}
		boolean toNether = dimension == 0;
		label = toNether ? "Nether" : "Overworld";
		double factor = toNether ? 1 / 8.0 : 8;
		int x = (int) Math.floor(s.x() * factor);
		int z = (int) Math.floor(s.z() * factor);
		if (text.changed(x, z)) {
			text.start().append(x).append(", ").append(z);
			text.done();
		}
		return text.get();
	}

	static int percent(long used, long max) {
		return max <= 0 ? 0 : (int) Math.max(0, Math.min(100, Math.round(100.0 * used / max)));
	}

	static int xpLeft(int needed, float progress) {
		return Math.max(0, needed - Math.round(progress * needed));
	}

	/** "4:05", or "1:24:05" from an hour. */
	static String duration(TextSlot t, long seconds) {
		if (t.changed(seconds)) {
			clock(t.start(), seconds);
			t.done();
		}
		return t.get();
	}

	/** "0:12.4", or "1:24:05.0" from an hour. */
	static String tenths(TextSlot t, long millis) {
		long tenths = millis / 100;
		if (t.changed(tenths)) {
			clock(t.start(), tenths / 10).append('.').append(tenths % 10);
			t.done();
		}
		return t.get();
	}

	/** Minecraft's day starts at 6:00; an hour is 1000 ticks. */
	static String worldTime(TextSlot t, long dayTime) {
		// Negative while the server has the daylight cycle off, on old versions.
		long minutes = (Math.abs(dayTime) % 24000L + 6000L) % 24000L * 60L / 1000L;
		if (t.changed(minutes)) {
			two(t.start().append(minutes / 60).append(':'), minutes % 60);
			t.done();
		}
		return t.get();
	}

	/** Yaw as F3 shows it (-180 to 180), then pitch. */
	static String rotation(TextSlot t, float yaw, float pitch) {
		int y = Math.round(CompassStrip.wrap(yaw) * 10);
		int p = Math.round(pitch * 10);
		if (t.changed(y, p)) {
			signed(signed(t.start(), y).append(" / "), p);
			t.done();
		}
		return t.get();
	}

	static String decimal(TextSlot t, double value, String suffix) {
		long tenths = Math.round(value * 10);
		if (t.changed(tenths, 0, suffix)) {
			Decimal.append(t.start(), tenths / 10.0, 1).append(suffix);
			t.done();
		}
		return t.get();
	}

	private static StringBuilder signed(StringBuilder b, int tenths) {
		if (tenths < 0) {
			b.append('-');
		}
		return Decimal.append(b, Math.abs(tenths) / 10.0, 1);
	}

	private static StringBuilder clock(StringBuilder b, long seconds) {
		long h = seconds / 3600;
		long m = seconds / 60 % 60;
		if (h > 0) {
			two(b.append(h).append(':'), m);
		} else {
			b.append(m);
		}
		return two(b.append(':'), seconds % 60);
	}

	private static StringBuilder two(StringBuilder b, long v) {
		return (v < 10 ? b.append('0') : b).append(v);
	}
}
