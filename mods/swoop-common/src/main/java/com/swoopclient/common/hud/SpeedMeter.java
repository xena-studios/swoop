package com.swoopclient.common.hud;

/** Speed over the ground from the position each tick, averaged over half a second. */
public final class SpeedMeter {
	private static final int TICKS = 10;
	/** Further than this in one tick is a teleport, not movement. */
	private static final double JUMP = 20;

	private final double[] steps = new double[TICKS];
	private int count;
	private int next;
	private boolean started;
	private double lastX;
	private double lastZ;

	public void reset() {
		started = false;
		count = 0;
		next = 0;
	}

	/** The position this tick; blocks per second. */
	public double tick(double x, double z) {
		double step = started ? Math.hypot(x - lastX, z - lastZ) : 0;
		if (step > JUMP) {
			reset();
			step = 0;
		}
		if (started) {
			steps[next] = step;
			next = (next + 1) % TICKS;
			count = Math.min(count + 1, TICKS);
		}
		started = true;
		lastX = x;
		lastZ = z;
		double sum = 0;
		for (int i = 0; i < count; i++) {
			sum += steps[i];
		}
		return count == 0 ? 0 : sum / count * 20;
	}
}
