package com.swoopclient.agent;

import java.awt.Canvas;
import java.awt.Dimension;
import java.awt.EventQueue;
import java.awt.Frame;
import java.awt.Window;
import java.awt.event.WindowEvent;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.function.BiConsumer;
import javax.swing.SwingUtilities;

/**
 * A window of its own for a game that asks LWJGL 2 to draw inside a Java window. The Java window
 * stays, hidden: the game takes its size from the canvas in it and stops when it's closed, so
 * the canvas follows the real window's size and closing the real window closes it too.
 *
 * <p>Runs in the boot class loader, called from LWJGL's Display (see {@link Patches}), and so
 * works Display by reflection. No lambdas or generic overrides: Forge before 1.8 looks through
 * every jar and logs a long error about what they compile to.
 */
public final class OwnWindow implements BiConsumer<Object, Object> {
	private static final int POLL_MS = 50;
	/** On the way to fullscreen the window is as big as the screen for a moment: not a size to keep. */
	private static final int SETTLED_MS = 1000;

	private static volatile Canvas canvas;
	/** The window's size to go back to after fullscreen. */
	private static volatile int width;
	private static volatile int height;

	/** Called by Display's own methods, with their argument. */
	@Override
	public void accept(Object caller, Object argument) {
		Class<?> display = (Class<?>) caller;
		if (argument instanceof Boolean) {
			try {
				setFullscreen(display, (Boolean) argument);
			} catch (Exception e) {
				throw OwnWindow.<RuntimeException>asIs(e);
			}
		} else {
			setParent(display, (Canvas) argument);
		}
	}

	/** Display's own exceptions go through as they are: the game catches them. */
	@SuppressWarnings("unchecked")
	private static <T extends Throwable> T asIs(Throwable e) throws T {
		throw (T) e;
	}

	/** In place of {@code Display.setParent}. */
	private static void setParent(Class<?> display, Canvas parent) {
		if (parent == null || parent == canvas) {
			return;
		}
		boolean first = canvas == null;
		canvas = parent;
		width = Math.max(1, parent.getWidth());
		height = Math.max(1, parent.getHeight());
		try {
			display.getMethod("setDisplayMode", mode(display).getClass()).invoke(null, mode(display));
			display.getMethod("setResizable", boolean.class).invoke(null, true);
			Frame frame = frame();
			if (frame != null && frame.getTitle() != null) {
				display.getMethod("setTitle", String.class).invoke(null, frame.getTitle());
			}
		} catch (ReflectiveOperationException e) {
			System.err.println("[Swoop] couldn't set up the game's window: " + e);
		}
		if (first) {
			Thread follow = new Thread("Swoop window") {
				@Override
				public void run() {
					follow(display);
				}
			};
			follow.setDaemon(true);
			follow.start();
		}
	}

	/**
	 * In place of {@code Display.setFullscreen}, and does the same. The game made the window as
	 * big as the screen on the way in, so leaving also puts its own size back.
	 */
	private static void setFullscreen(Class<?> display, boolean fullscreen) throws Exception {
		Method getMode = display.getMethod("getDisplayMode");
		Method change = display.getDeclaredMethod(
				"setDisplayModeAndFullscreenInternal", boolean.class, getMode.getReturnType());
		change.setAccessible(true);
		Object windowed = canvas == null ? null : mode(display);
		try {
			change.invoke(null, fullscreen, getMode.invoke(null));
			if (!fullscreen && windowed != null) {
				change.invoke(null, false, windowed);
			}
		} catch (InvocationTargetException e) {
			if (e.getCause() instanceof Exception) {
				throw (Exception) e.getCause();
			}
			throw e;
		}
	}

	private static Object mode(Class<?> display) throws ReflectiveOperationException {
		return Class.forName("org.lwjgl.opengl.DisplayMode", true, display.getClassLoader())
				.getConstructor(int.class, int.class).newInstance(width, height);
	}

	private static Frame frame() {
		Window w = SwingUtilities.getWindowAncestor(canvas);
		return w instanceof Frame ? (Frame) w : null;
	}

	/** Keeps the hidden Java window in step with the real one. */
	private static void follow(Class<?> display) {
		try {
			Method isCreated = display.getMethod("isCreated");
			Method isFullscreen = display.getMethod("isFullscreen");
			Method isCloseRequested = display.getMethod("isCloseRequested");
			Method getWidth = display.getMethod("getWidth");
			Method getHeight = display.getMethod("getHeight");
			boolean hidden = false;
			Dimension size = new Dimension(width, height);
			long since = 0;
			while (true) {
				Thread.sleep(POLL_MS);
				if (!(Boolean) isCreated.invoke(null)) {
					continue;
				}
				Frame frame = frame();
				if (!hidden && frame != null) {
					hidden = true;
					EventQueue.invokeLater(new Runnable() {
						@Override
						public void run() {
							frame.setVisible(false);
						}
					});
				}
				if ((Boolean) isCloseRequested.invoke(null) && frame != null) {
					EventQueue.invokeLater(new Runnable() {
						@Override
						public void run() {
							frame.dispatchEvent(new WindowEvent(frame, WindowEvent.WINDOW_CLOSING));
						}
					});
					return;
				}
				Dimension now = new Dimension((Integer) getWidth.invoke(null), (Integer) getHeight.invoke(null));
				if ((Boolean) isFullscreen.invoke(null) || now.width <= 0 || now.height <= 0) {
					continue;
				}
				if (!now.equals(canvas.getSize())) {
					canvas.setSize(now);
				}
				if (!now.equals(size)) {
					size = now;
					since = System.nanoTime();
				} else if (System.nanoTime() - since > SETTLED_MS * 1_000_000L) {
					width = size.width;
					height = size.height;
				}
			}
		} catch (ReflectiveOperationException e) {
			// The display went away as the game closed.
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}
}
