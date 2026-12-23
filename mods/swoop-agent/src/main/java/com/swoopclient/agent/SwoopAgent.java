package com.swoopclient.agent;

import java.lang.instrument.ClassFileTransformer;
import java.lang.instrument.Instrumentation;
import java.security.ProtectionDomain;

/**
 * Minecraft 1.13 to 1.16 set a window icon with {@code glfwSetWindowIcon}. On macOS the arm64
 * GLFW that Swoop swaps in reports that as an error ("Regular windows do not have icons on
 * macOS"), and those versions crash on any GLFW error. macOS windows have no icon anyway, so on
 * macOS this agent makes {@code GLFW.glfwSetWindowIcon} return without doing anything.
 */
public final class SwoopAgent {
	static final String GLFW = "org/lwjgl/glfw/GLFW";
	static final String METHOD = "glfwSetWindowIcon";

	private SwoopAgent() {}

	public static void premain(String args, Instrumentation inst) {
		if (!System.getProperty("os.name", "").toLowerCase().contains("mac")) {
			return;
		}
		inst.addTransformer(new ClassFileTransformer() {
			@Override
			public byte[] transform(ClassLoader loader, String name, Class<?> redefined,
					ProtectionDomain domain, byte[] bytes) {
				if (!GLFW.equals(name)) {
					return null;
				}
				try {
					byte[] out = ClassPatcher.emptyVoidMethods(bytes, METHOD);
					if (out != null) {
						System.out.println("[Swoop] glfwSetWindowIcon skipped on macOS");
					}
					return out;
				} catch (RuntimeException e) {
					// Leave the class as it was: the game may crash later, but never because of us.
					System.err.println("[Swoop] couldn't patch GLFW: " + e);
					return null;
				}
			}
		});
	}
}
