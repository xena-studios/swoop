package com.swoopclient.mc.platform;

import com.mojang.blaze3d.platform.InputConstants;
import com.mojang.blaze3d.platform.Window;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.screens.Screen;
//? if >=1.21 {
//? if >=1.21.11 {
import net.minecraft.resources.Identifier;
//?} else {
/*import net.minecraft.resources.ResourceLocation;
*///?}
//?} else {
/*import net.minecraft.resources.ResourceLocation;
*///?}

/**
 * The few game calls Swoop's shared code needs whose names or shapes differ between Minecraft
 * versions. Everything version-specific lives in this package; the rest of the mod calls these.
 */
public final class Mc {
	private Mc() {
	}

	/** The Minecraft version, e.g. "26.4.1". */
	public static String gameVersion() {
		//? if >=1.21.6 {
		return net.minecraft.SharedConstants.getCurrentVersion().name();
		//?} else if >=1.14 {
		/*return net.minecraft.SharedConstants.getCurrentVersion().getName();
		*///?} else {
		/*return net.minecraft.realms.RealmsSharedConstants.VERSION_STRING;
		*///?}
	}

	/** Plain text as a chat component. */
	public static net.minecraft.network.chat.Component text(String s) {
		//? if <1.19 {
		/*return new net.minecraft.network.chat.TextComponent(s);
		*///?} else {
		return net.minecraft.network.chat.Component.literal(s);
		//?}
	}

	public static Minecraft client() {
		return Minecraft.getInstance();
	}

	public static Font font() {
		return client().font;
	}

	public static Screen screen() {
		//? if >=26.2 {
		return client().gui.screen();
		//?} else {
		/*return client().screen;
		*///?}
	}

	public static void setScreen(Screen screen) {
		//? if >=26.2 {
		client().gui.setScreen(screen);
		//?} else {
		/*client().setScreen(screen);
		*///?}
	}

	/** True while the loading overlay (resource reload) covers the screen. */
	public static boolean loading() {
		//? if >=26.2 {
		return client().gui.overlay() != null;
		//?} else if >=1.14 {
		/*return client().getOverlay() != null;
		*///?} else {
		/*return false; // 1.13 reloads behind its own screen, no overlay
		*///?}
	}

	/** Remove the loading overlay (as vanilla does once it has faded out). */
	public static void clearOverlay() {
		//? if >=26.2 {
		client().gui.setOverlay(null);
		//?} else if >=1.14 {
		/*client().setOverlay(null);
		*///?}
	}

	public static Window window() {
		//? if >=1.15 {
		return client().getWindow();
		//?} else {
		/*return client().window;
		*///?}
	}

	public static int guiWidth() {
		return window().getGuiScaledWidth();
	}

	public static int guiHeight() {
		return window().getGuiScaledHeight();
	}

	/** Pixels per GUI pixel. */
	public static double guiScale() {
		return window().getGuiScale();
	}

	/** Pointer position in GUI pixels. */
	public static double mouseX() {
		//? if >=1.21.9 {
		return client().mouseHandler.getScaledXPos(window());
		//?} else {
		/*return client().mouseHandler.xpos() * guiWidth() / Math.max(1, window().getScreenWidth());
		*///?}
	}

	public static double mouseY() {
		//? if >=1.21.9 {
		return client().mouseHandler.getScaledYPos(window());
		//?} else {
		/*return client().mouseHandler.ypos() * guiHeight() / Math.max(1, window().getScreenHeight());
		*///?}
	}

	/** Whether a keyboard key (GLFW key code) is held. */
	public static boolean keyDown(int key) {
		//? if >=26.3 || <1.14 {
		return InputConstants.isKeyDown(key);
		//?} else if >=1.21.9 {
		/*return InputConstants.isKeyDown(window(), key);
		*///?} else {
		/*return InputConstants.isKeyDown(window().getWindow(), key);
		*///?}
	}

	public static boolean shiftDown() {
		return keyDown(Keys.LSHIFT) || keyDown(Keys.RSHIFT);
	}

	public static int fps() {
		//? if >=1.19.3 {
		return client().getFps();
		//?} else {
		/*String s = client().fpsString; // "<fps> fps ..." (the count itself is private before 1.19.3)
		int end = s.indexOf(' ');
		try {
			return Integer.parseInt(end < 0 ? s : s.substring(0, end));
		} catch (NumberFormatException e) {
			return 0;
		}
		*///?}
	}

	/** The longest start of {@code s} that fits in {@code width} GUI pixels. */
	public static String trimToWidth(String s, int width) {
		//? if >=1.16 {
		return font().plainSubstrByWidth(s, width);
		//?} else {
		/*return font().substrByWidth(s, width);
		*///?}
	}

	/** A key binding's current key, as Controls shows it ("W", "Left Button"). */
	public static String keyLabel(KeyMapping key) {
		//? if >=1.16 {
		return capital(key.getTranslatedKeyMessage().getString());
		//?} else {
		/*return capital(key.getTranslatedKeyMessage());
		*///?}
	}

	/** Letter keys as capitals: 1.13 to 1.16 name them in lower case. */
	private static String capital(String key) {
		return key.length() == 1 ? key.toUpperCase(java.util.Locale.ROOT) : key;
	}

	/** An entity's position (fields before 1.15). */
	public static double x(net.minecraft.world.entity.Entity e) {
		//? if >=1.15 {
		return e.getX();
		//?} else {
		/*return e.x;
		*///?}
	}

	public static double y(net.minecraft.world.entity.Entity e) {
		//? if >=1.15 {
		return e.getY();
		//?} else {
		/*return e.y;
		*///?}
	}

	public static double z(net.minecraft.world.entity.Entity e) {
		//? if >=1.15 {
		return e.getZ();
		//?} else {
		/*return e.z;
		*///?}
	}

	/** The block an entity stands in. */
	public static net.minecraft.core.BlockPos blockPos(net.minecraft.world.entity.Entity e) {
		//? if >=1.16 {
		return e.blockPosition();
		//?} else {
		/*return new net.minecraft.core.BlockPos(e);
		*///?}
	}

	/** Turn an entity to face yaw/pitch (degrees). */
	public static void setRotation(net.minecraft.world.entity.Entity e, float yaw, float pitch) {
		//? if >=1.17 {
		e.setYRot(yaw);
		e.setXRot(pitch);
		//?} else {
		/*e.yRot = yaw;
		e.xRot = pitch;
		*///?}
	}

	public static float yaw(net.minecraft.world.entity.Entity e) {
		//? if >=1.17 {
		return e.getYRot();
		//?} else {
		/*return e.yRot;
		*///?}
	}

	/** Dev checks: run a command as the player (no slash). */
	public static void command(String command) {
		net.minecraft.client.player.LocalPlayer p = client().player;
		if (p == null) {
			return;
		}
		//? if >=1.19.3 {
		p.connection.sendCommand(command);
		//?} else if >=1.19 {
		/*if (!p.commandUnsigned(command)) {
			p.commandSigned(command, null);
		}
		*///?} else {
		/*p.chat("/" + command);
		*///?}
	}

	/** Whether the vanilla debug screen (F3) is open. */
	public static boolean debugScreen() {
		//? if >=1.21.9 {
		// The F3 overlay itself, not always-on debug entries (hitboxes, ...) without it.
		//? if >=1.21.11 {
		return client().debugEntries.isOverlayVisible() && !hudHidden();
		//?} else {
		/*return client().debugEntries.isF3Visible() && !hudHidden();
		*///?}
		//?} else if >=1.20.2 {
		/*return client().getDebugOverlay().showDebugScreen();
		*///?} else {
		/*return client().options.renderDebug;
		*///?}
	}

	/** Hide or show the HUD (F1). */
	public static void setHudHidden(boolean hidden) {
		//? if >=26.2 {
		if (client().gui.hud.isHidden() != hidden) {
			client().gui.hud.toggle();
		}
		//?} else {
		/*client().options.hideGui = hidden;
		*///?}
	}

	/** Show a toast in the game's toast list. */
	public static void addToast(net.minecraft.client.gui.components.toasts.Toast toast) {
		//? if >=26.2 {
		client().gui.toastManager().addToast(toast);
		//?} else if >=1.21.2 {
		/*client().getToastManager().addToast(toast);
		*///?} else {
		/*client().getToasts().addToast(toast);
		*///?}
	}

	/** The entities of the client's world. */
	public static Iterable<net.minecraft.world.entity.Entity> entities() {
		//? if >=1.14 {
		return client().level.entitiesForRendering();
		//?} else {
		/*return client().level.loadedEntities; // 1.13: "entities" is the lightning list
		*///?}
	}

	/** The players in the client's world (you included). */
	public static java.util.List<net.minecraft.world.entity.player.Player> players() {
		java.util.List<net.minecraft.world.entity.player.Player> out = new java.util.ArrayList<net.minecraft.world.entity.player.Player>();
		if (client().level == null) {
			return out;
		}
		//? if >=1.15 {
		out.addAll(client().level.players());
		//?} else {
		/*for (net.minecraft.world.entity.Entity e : entities()) {
			if (e instanceof net.minecraft.world.entity.player.Player) {
				out.add((net.minecraft.world.entity.player.Player) e);
			}
		}
		*///?}
		return out;
	}

	/** Run on the client thread (queued; at once when already there before 1.14). */
	public static void execute(Runnable task) {
		//? if >=1.14 {
		client().execute(task);
		//?} else {
		/*client().submit(task);
		*///?}
	}

	/**
	 * Leave the world or server the game is in, as the pause menu's Disconnect does (Swoop Core:
	 * accepting a friend's invite, before connecting to their server).
	 */
	public static void leaveWorld() {
		Minecraft c = client();
		if (c.level == null) {
			return;
		}
		//? if >=1.21.9 {
		c.disconnectFromWorld(text("Joining a friend"));
		//?} else if >=1.21.6 {
		/*net.minecraft.client.gui.screens.PauseScreen.disconnectFromWorld(c, text("Joining a friend"));
		*///?} else if >=1.20.2 {
		/*c.level.disconnect();
		c.disconnect();
		*///?} else if >=1.14 {
		/*c.level.disconnect();
		c.clearLevel();
		*///?} else {
		/*c.level.disconnect();
		c.setLevel(null);
		*///?}
	}

	/**
	 * Open the game's own yes/no screen; {@code answer} gets the choice (and must set the next
	 * screen itself, as the game's callers do).
	 */
	public static void confirm(String title, String message, String yes, String no, java.util.function.Consumer<Boolean> answer) {
		//? if >=1.16 {
		setScreen(new net.minecraft.client.gui.screens.ConfirmScreen(b -> answer.accept(b), text(title), text(message), text(yes), text(no)));
		//?} else if >=1.14 {
		/*setScreen(new net.minecraft.client.gui.screens.ConfirmScreen(b -> answer.accept(b), text(title), text(message), yes, no));
		*///?} else {
		/*setScreen(new net.minecraft.client.gui.screens.ConfirmScreen((b, id) -> answer.accept(b), title, message, yes, no, 0));
		*///?}
	}

	/** Connect to a server by address ("host" or "host:port"), with the version's own connect screen. */
	public static void connect(String address) {
		Minecraft c = client();
		net.minecraft.client.gui.screens.TitleScreen parent = new net.minecraft.client.gui.screens.TitleScreen();
		//? if >=1.20.5 {
		net.minecraft.client.multiplayer.ServerData data = new net.minecraft.client.multiplayer.ServerData(address, address, net.minecraft.client.multiplayer.ServerData.Type.OTHER);
		net.minecraft.client.gui.screens.ConnectScreen.startConnecting(parent, c, net.minecraft.client.multiplayer.resolver.ServerAddress.parseString(address), data, false, null);
		//?} else if >=1.20.2 {
		/*net.minecraft.client.multiplayer.ServerData data = new net.minecraft.client.multiplayer.ServerData(address, address, net.minecraft.client.multiplayer.ServerData.Type.OTHER);
		net.minecraft.client.gui.screens.ConnectScreen.startConnecting(parent, c, net.minecraft.client.multiplayer.resolver.ServerAddress.parseString(address), data, false);
		*///?} else if <1.17 {
		/*net.minecraft.client.multiplayer.ServerData data = new net.minecraft.client.multiplayer.ServerData(address, address, false);
		setScreen(new net.minecraft.client.gui.screens.ConnectScreen(parent, c, data));
		*///?} else if <1.20 {
		/*net.minecraft.client.multiplayer.ServerData data = new net.minecraft.client.multiplayer.ServerData(address, address, false);
		net.minecraft.client.gui.screens.ConnectScreen.startConnecting(parent, c, net.minecraft.client.multiplayer.resolver.ServerAddress.parseString(address), data);
		*///?} else {
		/*net.minecraft.client.multiplayer.ServerData data = new net.minecraft.client.multiplayer.ServerData(address, address, false);
		net.minecraft.client.gui.screens.ConnectScreen.startConnecting(parent, c, net.minecraft.client.multiplayer.resolver.ServerAddress.parseString(address), data, false);
		*///?}
	}

	/** Remove every toast from the game's toast list. */
	public static void clearToasts() {
		//? if >=26.2 {
		client().gui.toastManager().clear();
		//?} else if >=1.21.2 {
		/*client().getToastManager().clear();
		*///?} else {
		/*client().getToasts().clear();
		*///?}
	}

	//? if >=1.14 {
	public static net.minecraft.client.Camera camera() {
		//? if >=26.2 {
		return client().gameRenderer.mainCamera();
		//?} else {
		/*return client().gameRenderer.getMainCamera();
		*///?}
	}
	//?}

	/** The framebuffer the world and GUI are drawn to. */
	public static com.mojang.blaze3d.pipeline.RenderTarget mainTarget() {
		//? if >=26.2 {
		return client().gameRenderer.mainRenderTarget();
		//?} else {
		/*return client().getMainRenderTarget();
		*///?}
	}

	/**
	 * The server hides positions from this player (the reducedDebugInfo game rule): then Swoop
	 * shows no coordinates, facing, biome or distances either, as vanilla's F3 doesn't.
	 */
	public static boolean positionHidden() {
		net.minecraft.client.player.LocalPlayer player = client().player;
		return player != null && player.isReducedDebugInfo();
	}

	public static boolean hudHidden() {
		//? if >=26.2 {
		return client().gui.hud.isHidden();
		//?} else {
		/*return client().options.hideGui;
		*///?}
	}

	/** A Swoop key binding, listed under "Swoop" in Controls. Pass -1 for unbound. */
	public static KeyMapping key(String name, int glfwKey) {
		int code = glfwKey < 0 ? InputConstants.UNKNOWN.getValue() : glfwKey;
		//? if >=26.3 {
		return new KeyMapping(name, InputConstants.Type.KEYBOARD, code, KeyCategory.SWOOP);
		//?} else if >=1.21.9 {
		/*return new KeyMapping(name, InputConstants.Type.KEYSYM, code, KeyCategory.SWOOP);
		*///?} else {
		/*return new KeyMapping(name, InputConstants.Type.KEYSYM, code, "Swoop");
		*///?}
	}

	/** The name of a key code for display ("Right Shift"). */
	public static String keyName(int glfwKey) {
		if (glfwKey < 0) {
			return "None";
		}
		//? if >=26.3 {
		return InputConstants.Type.KEYBOARD.getOrCreate(glfwKey).getDisplayName().getString();
		//?} else if >=1.16 {
		/*return capital(InputConstants.Type.KEYSYM.getOrCreate(glfwKey).getDisplayName().getString());
		*///?} else {
		/*String letter = org.lwjgl.glfw.GLFW.glfwGetKeyName(glfwKey, 0);
		if (letter != null) {
			return capital(letter);
		}
		return net.minecraft.client.resources.language.I18n.get(InputConstants.Type.KEYSYM.getOrCreate(glfwKey).getName());
		*///?}
	}

	//? if >=1.21 {
	//? if >=1.21.11 {
	public static Identifier id(String path) {
	//?} else {
	/*public static ResourceLocation id(String path) {
	*///?}
		//? if >=1.21.11 {
		return Identifier.fromNamespaceAndPath("swoop", path);
		//?} else {
		/*return ResourceLocation.fromNamespaceAndPath("swoop", path);
		*///?}
	}
	//?} else {
	/*public static ResourceLocation id(String path) {
		return new ResourceLocation("swoop", path);
	}
	*///?}

	/** The biome at {@code pos}, as a display name ("Dark Forest"). */
	public static String biome(net.minecraft.world.level.Level level, net.minecraft.core.BlockPos pos) {
		//? if >=1.18.2 && <1.19 {
		/*// The 1.18.2 jar also runs on 1.18 and 1.18.1, whose getBiome returns the biome itself (no Holder).
		if (!biomeHolders) {
			return biomeBeforeHolders(level, pos);
		}
		try {
			return level.getBiome(pos).unwrapKey().map(k -> prettify(k.location().getPath())).orElse("Unknown");
		} catch (LinkageError e) {
			biomeHolders = false;
			return biomeBeforeHolders(level, pos);
		}
		*///?} else if >=1.18.2 {
		return level.getBiome(pos).unwrapKey()
				//? if >=1.21.2 {
				//? if >=1.21.11 {
				.map(k -> prettify(k.identifier().getPath()))
				//?} else {
				/*.map(k -> prettify(k.location().getPath()))
				*///?}
				//?} else {
				/*.map(k -> prettify(k.location().getPath()))
				*///?}
				.orElse("Unknown");
		//?} else if >=1.16.2 && <1.17 {
		/*// The 1.16.5 jar also runs on 1.16 and 1.16.1, which have no registry access (static registries).
		try {
			ResourceLocation id = level.registryAccess().registryOrThrow(net.minecraft.core.Registry.BIOME_REGISTRY).getKey(level.getBiome(pos));
			return id == null ? "Unknown" : prettify(id.getPath());
		} catch (LinkageError e) {
			Object biome = level.getBiome(pos);
			try {
				for (java.lang.reflect.Field f : net.minecraft.core.Registry.class.getFields()) {
					if (java.lang.reflect.Modifier.isStatic(f.getModifiers()) && net.minecraft.core.Registry.class.isAssignableFrom(f.getType())) {
						@SuppressWarnings("unchecked")
						ResourceLocation id = ((net.minecraft.core.Registry<Object>) f.get(null)).getKey(biome);
						if (id != null) {
							return prettify(id.getPath());
						}
					}
				}
			} catch (Exception e2) {
				// below
			}
			return "Unknown";
		}
		*///?} else if >=1.16 {
		/*ResourceLocation id = level.registryAccess().registryOrThrow(net.minecraft.core.Registry.BIOME_REGISTRY).getKey(level.getBiome(pos));
		return id == null ? "Unknown" : prettify(id.getPath());
		*///?} else {
		/*ResourceLocation id = net.minecraft.core.Registry.BIOME.getKey(level.getBiome(pos));
		return id == null ? "Unknown" : prettify(id.getPath());
		*///?}
	}

	//? if >=1.18.2 && <1.19 {
	/*private static boolean biomeHolders = true;

	/^* 1.18 and 1.18.1: the biome from the level's own one-argument lookup, by reflection (its return type differs). ^/
	private static String biomeBeforeHolders(net.minecraft.world.level.Level level, net.minecraft.core.BlockPos pos) {
		try {
			for (java.lang.reflect.Method m : net.minecraft.world.level.LevelReader.class.getMethods()) {
				if (m.getParameterCount() == 1 && m.getParameterTypes()[0] == net.minecraft.core.BlockPos.class
						&& m.getReturnType() == net.minecraft.world.level.biome.Biome.class) {
					Object biome = m.invoke(level, pos);
					// RegistryAccess is a class there (an interface from 1.18.2): reached by reflection too.
					Object access = null;
					for (java.lang.reflect.Method a : net.minecraft.world.level.Level.class.getMethods()) {
						if (a.getParameterCount() == 0 && a.getReturnType() == net.minecraft.core.RegistryAccess.class) {
							access = a.invoke(level);
							break;
						}
					}
					if (access == null) {
						return "Unknown";
					}
					for (java.lang.reflect.Method r : access.getClass().getMethods()) {
						if (r.getParameterCount() == 1 && r.getParameterTypes()[0] == net.minecraft.resources.ResourceKey.class
								&& net.minecraft.core.Registry.class.isAssignableFrom(r.getReturnType())) {
							@SuppressWarnings("unchecked")
							net.minecraft.core.Registry<Object> reg = (net.minecraft.core.Registry<Object>) r.invoke(access, net.minecraft.core.Registry.BIOME_REGISTRY);
							ResourceLocation id = reg.getKey(biome);
							return id == null ? "Unknown" : prettify(id.getPath());
						}
					}
				}
			}
		} catch (Exception e) {
			// below
		}
		return "Unknown";
	}
	*///?}

	private static String prettify(String id) {
		StringBuilder b = new StringBuilder();
		for (String part : id.split("_")) {
			if (part.isEmpty()) {
				continue;
			}
			if (b.length() > 0) {
				b.append(' ');
			}
			b.append(Character.toUpperCase(part.charAt(0))).append(part.substring(1));
		}
		return b.toString();
	}

	//? if >=1.21.9 {
	/** Swoop's key category in Controls. */
	static final class KeyCategory {
		static final KeyMapping.Category SWOOP = KeyMapping.Category.register(id("swoop"));
	}
	//?}
}
