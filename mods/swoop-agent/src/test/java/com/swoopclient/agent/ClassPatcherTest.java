package com.swoopclient.agent;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import org.junit.jupiter.api.Test;

class ClassPatcherTest {
	private static byte[] stub() throws Exception {
		try (InputStream in = ClassPatcherTest.class.getResourceAsStream("/org/lwjgl/glfw/GLFW.class")) {
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			byte[] buf = new byte[4096];
			for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
			return out.toByteArray();
		}
	}

	/** Defines the given GLFW bytes in a fresh loader so the patched copy is what runs. */
	private static Class<?> define(byte[] bytes) {
		return new ClassLoader(ClassPatcherTest.class.getClassLoader()) {
			Class<?> load() {
				return defineClass("org.lwjgl.glfw.GLFW", bytes, 0, bytes.length);
			}
		}.load();
	}

	@Test
	void originalThrowsPatchedReturns() throws Exception {
		Method original = define(stub()).getMethod("glfwSetWindowIcon", long.class, Object.class);
		InvocationTargetException e = assertThrows(InvocationTargetException.class, () -> original.invoke(null, 1L, null));
		assertInstanceOf(IllegalStateException.class, e.getCause());

		byte[] patched = ClassPatcher.emptyVoidMethods(stub(), SwoopAgent.METHOD);
		assertNotNull(patched);
		Class<?> cls = define(patched);
		cls.getMethod("glfwSetWindowIcon", long.class, Object.class).invoke(null, 1L, null);
		// Other methods are untouched, and the native one is left alone.
		assertEquals(3, cls.getMethod("glfwGetVersionMajor").invoke(null));
		assertNotNull(cls.getMethod("nglfwSetWindowIcon", long.class, int.class, long.class));
	}

	@Test
	void noSuchMethodMeansNoChange() throws Exception {
		assertNull(ClassPatcher.emptyVoidMethods(stub(), "glfwNothing"));
	}

	@Test
	void rejectsNonClassBytes() {
		assertThrows(IllegalArgumentException.class, () -> ClassPatcher.emptyVoidMethods(new byte[] {1, 2, 3, 4, 0, 0, 0, 0, 0, 0}, "x"));
	}
}
