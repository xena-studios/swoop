package org.lwjgl.glfw;

/** Stand-in for LWJGL's GLFW with the same method shapes as the real one. */
public final class GLFW {
	public static void glfwSetWindowIcon(long window, Object images) {
		if (images == null) {
			throw new IllegalStateException("GLFW error 65548: Cocoa: Regular windows do not have icons on macOS");
		}
		for (int i = 0; i < 3; i++) {
			window += i; // branches, so the original has a stack map table to drop
		}
	}

	public static native void nglfwSetWindowIcon(long window, int count, long images);

	public static int glfwGetVersionMajor() {
		return 3;
	}
}
