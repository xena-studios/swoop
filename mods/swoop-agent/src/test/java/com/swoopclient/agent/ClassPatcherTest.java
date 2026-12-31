package com.swoopclient.agent;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import org.junit.jupiter.api.Test;

class ClassPatcherTest {
	private static byte[] stub() throws Exception {
		return read("/org/lwjgl/glfw/GLFW.class");
	}

	private static byte[] read(String path) throws Exception {
		try (InputStream in = ClassPatcherTest.class.getResourceAsStream(path)) {
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			byte[] buf = new byte[4096];
			for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
			return out.toByteArray();
		}
	}

	/** Defines the given GLFW bytes in a fresh loader so the patched copy is what runs. */
	private static Class<?> define(byte[] bytes) {
		return define("org.lwjgl.glfw.GLFW", bytes);
	}

	private static Class<?> define(String name, byte[] bytes) {
		return new ClassLoader(ClassPatcherTest.class.getClassLoader()) {
			Class<?> load() {
				return defineClass(name, bytes, 0, bytes.length);
			}
		}.load();
	}

	@Test
	void originalThrowsPatchedReturns() throws Exception {
		Method original = define(stub()).getMethod("glfwSetWindowIcon", long.class, Object.class);
		InvocationTargetException e = assertThrows(InvocationTargetException.class, () -> original.invoke(null, 1L, null));
		assertInstanceOf(IllegalStateException.class, e.getCause());

		byte[] patched = ClassPatcher.emptyVoidMethods(stub(), Patches.METHOD);
		assertNotNull(patched);
		Class<?> cls = define(patched);
		cls.getMethod("glfwSetWindowIcon", long.class, Object.class).invoke(null, 1L, null);
		// Other methods are untouched, and the native one is left alone.
		assertEquals(3, cls.getMethod("glfwGetVersionMajor").invoke(null));
		assertNotNull(cls.getMethod("nglfwSetWindowIcon", long.class, int.class, long.class));
	}

	/** Without a canvas (1.6 and later), fullscreen works as it did. */
	@Test
	void displayCallsUs() throws Exception {
		byte[] original = read("/org/lwjgl/opengl/Display.class");
		Class<?> cls = define("org.lwjgl.opengl.Display", Patches.patchDisplay(original));
		cls.getMethod("setParent", java.awt.Canvas.class).invoke(null, (Object) null);
		assertNull(cls.getField("parent").get(null));
		cls.getMethod("setFullscreen", boolean.class).invoke(null, true);
		assertEquals(true, cls.getField("fullscreen").get(null));
		// Another class with that name is left alone.
		assertNull(Patches.patchDisplay(stub()));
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
