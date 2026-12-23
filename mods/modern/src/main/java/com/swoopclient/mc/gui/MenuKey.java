package com.swoopclient.mc.gui;

/** A Swoop menu that handles the menu key (Right Shift) itself: closing, or going back. */
public interface MenuKey {
	/** The menu key was pressed on this screen. Return true if it was used. */
	boolean onMenuKey();
}
