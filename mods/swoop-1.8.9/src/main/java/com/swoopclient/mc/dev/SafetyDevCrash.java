package com.swoopclient.mc.dev;

/**
 * Dev only (left out of release jars): SWOOP_SAFETY_CRASH crashes the game on the first client
 * tick, with a stack that runs through the named module's code ("perf.entityculling", "fps",
 * "core", …), to produce real crash reports for testing the launcher's safety net
 * (swoop-core safety.rs).
 */
public final class SafetyDevCrash {
	private static final String MODULE = System.getenv("SWOOP_SAFETY_CRASH");

	private SafetyDevCrash() {
	}

	public static void tick() {
		if (MODULE == null) {
			return;
		}
		RuntimeException e = new RuntimeException("Swoop test crash (SWOOP_SAFETY_CRASH=" + MODULE + ")");
		String owner = ownerClass(MODULE);
		if (owner != null) {
			// Put the module's class on top, as if the throw came from inside it.
			StackTraceElement[] real = e.getStackTrace();
			StackTraceElement[] faked = new StackTraceElement[real.length + 1];
			String simple = owner.substring(owner.lastIndexOf('.') + 1);
			faked[0] = new StackTraceElement(owner, "render", simple + ".java", 42);
			System.arraycopy(real, 0, faked, 1, real.length);
			e.setStackTrace(faked);
		}
		throw e;
	}

	private static String ownerClass(String module) {
		if ("perf.entityculling".equals(module)) {
			return "com.swoopclient.mc.perf.EntityCulling";
		}
		if ("perf.chunks".equals(module)) {
			return "com.swoopclient.mc.perf.ChunkTweaks";
		}
		if ("waypoints".equals(module)) {
			return "com.swoopclient.mc.waypoints.WaypointRenderer";
		}
		if ("core".equals(module) || module.isEmpty()) {
			return null;
		}
		String name = Character.toUpperCase(module.charAt(0)) + module.substring(1);
		return "com.swoopclient.mc.hud.modules." + name + "Module";
	}
}
