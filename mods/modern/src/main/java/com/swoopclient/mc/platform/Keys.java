package com.swoopclient.mc.platform;

//? if >=1.17 {
import com.mojang.blaze3d.platform.InputConstants;
//?} else {
/*import org.lwjgl.glfw.GLFW;
*///?}

/**
 * Key codes Swoop checks. They're the game's own constants (InputConstants.KEY_*: GLFW codes
 * before 26.x, SDL-based from 26.x); before 1.17 the game has no such constants and uses GLFW's.
 */
public final class Keys {
	private Keys() {
	}

	//? if >=1.17 {
	public static final int ESCAPE = InputConstants.KEY_ESCAPE;
	public static final int RETURN = InputConstants.KEY_RETURN;
	public static final int NUMPADENTER = InputConstants.KEY_NUMPADENTER;
	public static final int TAB = InputConstants.KEY_TAB;
	public static final int SPACE = InputConstants.KEY_SPACE;
	public static final int BACKSPACE = InputConstants.KEY_BACKSPACE;
	public static final int DELETE = InputConstants.KEY_DELETE;
	public static final int LEFT = InputConstants.KEY_LEFT;
	public static final int RIGHT = InputConstants.KEY_RIGHT;
	public static final int UP = InputConstants.KEY_UP;
	public static final int DOWN = InputConstants.KEY_DOWN;
	public static final int LSHIFT = InputConstants.KEY_LSHIFT;
	public static final int RSHIFT = InputConstants.KEY_RSHIFT;
	public static final int B = InputConstants.KEY_B;
	public static final int C = InputConstants.KEY_C;
	public static final int H = InputConstants.KEY_H;
	public static final int M = InputConstants.KEY_M;
	public static final int J = InputConstants.KEY_J;
	/** 1 to 9 follow each other. */
	public static final int ONE = InputConstants.KEY_1;
	//?} else {
	/*public static final int ESCAPE = GLFW.GLFW_KEY_ESCAPE;
	public static final int RETURN = GLFW.GLFW_KEY_ENTER;
	public static final int NUMPADENTER = GLFW.GLFW_KEY_KP_ENTER;
	public static final int TAB = GLFW.GLFW_KEY_TAB;
	public static final int SPACE = GLFW.GLFW_KEY_SPACE;
	public static final int BACKSPACE = GLFW.GLFW_KEY_BACKSPACE;
	public static final int DELETE = GLFW.GLFW_KEY_DELETE;
	public static final int LEFT = GLFW.GLFW_KEY_LEFT;
	public static final int RIGHT = GLFW.GLFW_KEY_RIGHT;
	public static final int UP = GLFW.GLFW_KEY_UP;
	public static final int DOWN = GLFW.GLFW_KEY_DOWN;
	public static final int LSHIFT = GLFW.GLFW_KEY_LEFT_SHIFT;
	public static final int RSHIFT = GLFW.GLFW_KEY_RIGHT_SHIFT;
	public static final int B = GLFW.GLFW_KEY_B;
	public static final int C = GLFW.GLFW_KEY_C;
	public static final int H = GLFW.GLFW_KEY_H;
	public static final int M = GLFW.GLFW_KEY_M;
	public static final int J = GLFW.GLFW_KEY_J;
	public static final int ONE = GLFW.GLFW_KEY_1;
	*///?}
}
