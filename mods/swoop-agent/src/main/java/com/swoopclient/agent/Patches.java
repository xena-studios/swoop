package com.swoopclient.agent;

import java.lang.instrument.ClassFileTransformer;
import java.lang.instrument.Instrumentation;
import java.security.ProtectionDomain;

/**
 * Fixes for old versions on macOS, made in LWJGL so they work on every loader:
 *
 * <ul>
 *   <li>Minecraft 1.13 to 1.16 set a window icon with {@code glfwSetWindowIcon}. The arm64 GLFW
 *       that Swoop swaps in reports that as an error ("Regular windows do not have icons on
 *       macOS"), and those versions crash on any GLFW error. macOS windows have no icon anyway, so
 *       it returns without doing anything.
 *   <li>Minecraft up to 1.5.2 draws inside a Java (AWT) window, which on Apple silicon comes out
 *       with red and blue swapped and a title bar's height too high. {@link OwnWindow} gives it a
 *       window of its own, as 1.6 and later have.
 * </ul>
 */
public final class Patches {
	static final String GLFW = "org/lwjgl/glfw/GLFW";
	static final String METHOD = "glfwSetWindowIcon";
	static final String DISPLAY = "org/lwjgl/opengl/Display";
	private static final String OWN_WINDOW = "com.swoopclient.agent.OwnWindow";

	private Patches() {}

	public static void install(Instrumentation inst) {
		inst.addTransformer(new ClassFileTransformer() {
			@Override
			public byte[] transform(ClassLoader loader, String name, Class<?> redefined,
					ProtectionDomain domain, byte[] bytes) {
				try {
					if (GLFW.equals(name)) {
						byte[] out = ClassPatcher.emptyVoidMethods(bytes, METHOD);
						if (out != null) {
							System.out.println("[Swoop] glfwSetWindowIcon skipped on macOS");
						}
						return out;
					}
					if (DISPLAY.equals(name)) {
						return patchDisplay(bytes);
					}
				} catch (RuntimeException e) {
					// Leave the class as it was: the game may crash later, but never because of us.
					System.err.println("[Swoop] couldn't patch " + name + ": " + e);
				}
				return null;
			}
		});
	}

	/** LWJGL 2's Display, with {@link OwnWindow} in place of an AWT parent; null when it isn't that. */
	static byte[] patchDisplay(byte[] bytes) {
		byte[] out = ClassPatcher.callInstead(bytes, "setParent", "(Ljava/awt/Canvas;)V", OWN_WINDOW);
		return out == null ? null : ClassPatcher.callInstead(out, "setFullscreen", "(Z)V", OWN_WINDOW);
	}
}
