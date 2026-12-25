package com.swoopclient.mc.dev;

import com.swoopclient.mc.hud.*;

import com.swoopclient.common.ServerPolicy;
import com.swoopclient.common.UiTheme;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.gui.Theme;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.ConnectScreen;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.entity.Entity;
import net.minecraft.entity.LivingEntity;

import java.util.Arrays;
import java.util.List;

/**
 * Development only, off unless SWOOP_HUD_AUTOSHOT=host:port is set: joins that server and
 * walks through the HUD, the settings screen (both themes) and the HUD editor, saving a
 * screenshot of each to screenshots/ from inside the game (no OS input). The server must
 * have the player opped so the setup commands work.
 */
public final class HudDevShots {
	private static final String SERVER = System.getenv("SWOOP_HUD_AUTOSHOT");
	private static int titleTicks;
	private static boolean connected;
	private static int t = -1;
	private static HudEditorScreen editor;
	private static int guiScale;

	private HudDevShots() {
	}

	public static void tick(MinecraftClient c) {
		if (SERVER == null || SERVER.isEmpty()) {
			return;
		}
		if (c.world == null || c.player == null) {
			if (!connected && c.currentScreen instanceof SwoopTitleScreen && ++titleTicks == 40) {
				String[] hp = SERVER.split(":");
				connected = true;
				com.swoopclient.mc.core.Mc.prepareJoin();
				c.setScreen(new ConnectScreen(c.currentScreen, c, hp[0], hp.length > 1 ? Integer.parseInt(hp[1]) : 25565));
			}
			return;
		}
		t++;
		// The game pauses when its window isn't focused; screenshots run in the background.
		c.options.pauseOnLostFocus = false;
		if (c.currentScreen instanceof net.minecraft.client.gui.screen.GameMenuScreen && t < 300) {
			c.setScreen(null);
		}
		if (c.player.getHealth() <= 0 && t % 20 == 1) {
			// Still dead from an earlier run: respawn before anything else.
			c.player.requestRespawn();
			c.setScreen(null);
		}
		int fwd = c.options.forwardKey.getCode();
		switch (t) {
			case 10: Shots.clearPopups(c); cmd(c, "/achievement give achievement.openInventory"); break;
			case 20: cmd(c, "/gamemode 0"); break;
			case 22: cmd(c, "/time set 6000"); break;
			case 24: cmd(c, "/weather clear"); break;
			case 26: cmd(c, "/tp @p 0 4 0 -30 10"); break;
			case 30: cmd(c, "/replaceitem entity @p slot.armor.head diamond_helmet 1 40"); break;
			case 32: cmd(c, "/replaceitem entity @p slot.armor.chest iron_chestplate 1 90"); break;
			case 34: cmd(c, "/replaceitem entity @p slot.armor.legs diamond_leggings 1 300"); break;
			case 36: cmd(c, "/replaceitem entity @p slot.armor.feet diamond_boots 1 10"); break;
			case 38: cmd(c, "/replaceitem entity @p slot.hotbar.0 diamond_sword"); break;
			case 40: cmd(c, "/effect @p 1 95 1"); break;
			case 41: cmd(c, "/give @p arrow 64"); break;
			case 42: cmd(c, "/effect @p 5 50 0"); break;
			case 44: cmd(c, "/effect @p 12 300 0"); break;
			case 46: Shots.clearPopups(c); cmd(c, "/summon Pig ~1 ~ ~2 {NoAI:1,Health:200f,Attributes:[{Name:generic.maxHealth,Base:200}]}"); break;
			case 60: c.player.inventory.selectedSlot = 0; break;
			// Three landed hits for the combo and reach displays (10 ticks apart: hurt time).
			case 70: case 82: case 94: hit(c); break;
			case 120:
				com.swoopclient.common.hud.Stopwatch.INSTANCE.press(System.nanoTime() / 1000000L);
				Hud.STYLE.settings.kind.set("swoop");
				for (HudModule m : Hud.all()) {
					m.resetLayout(); // an earlier run saved its own
					m.setUserEnabled(true);
				}
				break;
			case 128: KeyBinding.setKeyPressed(fwd, true); break;
			case 131: shot(c, "hud-1-ingame-all"); KeyBinding.setKeyPressed(fwd, false); break;
			case 140:
				for (HudModule m : Hud.all()) {
					m.setUserEnabled(Arrays.asList("fps", "keystrokes", "cps", "armor", "potions", "coords").contains(m.id()));
				}
				break;
			case 146: shot(c, "hud-2-ingame-defaults"); break;
			case 150:
				SwoopMod.MODULES.applyPolicy(new ServerPolicy(Arrays.asList("coords", "reach")));
				c.setScreen(new SwoopSettingsScreen(null, Hud.KEYSTROKES));
				break;
			case 160: shot(c, "hud-3-settings-swoop"); break;
			case 162: ((SwoopSettingsScreen) c.currentScreen).debugOpenColor(Hud.KEYSTROKES, "pressedColor"); break;
			case 170: shot(c, "hud-4-settings-colorpicker"); break;
			case 172:
				Theme.set(UiTheme.CLASSIC);
				c.setScreen(new SwoopSettingsScreen(null, Hud.COORDS));
				break;
			case 182: shot(c, "hud-5-settings-classic"); break;
			case 184:
				Theme.set(UiTheme.SWOOP);
				SwoopMod.MODULES.applyPolicy(ServerPolicy.NONE);
				c.setScreen(new SwoopSettingsScreen(null, com.swoopclient.common.Category.HUD));
				break;
			case 192: shot(c, "hud-6-settings-hud-tab"); break;
			case 194:
				Hud.CLOCK.setUserEnabled(true);
				editor = new HudEditorScreen(null);
				c.setScreen(editor);
				break;
			case 202: {
				// Drag the clock towards the centre so the snap guide shows.
				float l = Hud.CLOCK.left(c, editor.width, true);
				float top = Hud.CLOCK.top(c, editor.height, true);
				editor.mouseClicked((int) l + 2, (int) top + 2, 0);
				editor.mouseDragged(editor.width / 2 - 2, editor.height / 3, 0, 100);
				break;
			}
			case 210: shot(c, "hud-7-editor-drag"); break;
			case 212:
				editor.mouseReleased(0, 0, 0);
				Hud.CLOCK.resetLayout();
				Hud.CLOCK.setUserEnabled(false);
				break;
			case 220: shot(c, "hud-8-editor"); break;
			case 222: editor.debugPick(Hud.CPS); break;
			case 230: shot(c, "hud-9-style-picker"); break;
			case 232: editor.debugPick(null); break;
			case 240: shot(c, "hud-10-style-picker-all"); break;
			case 242:
				guiScale = c.options.guiScale;
				c.options.guiScale = 1;
				c.setScreen(new StyleGrid());
				break;
			case 252: shot(c, "hud-11-style-grid"); break;
			case 254:
				c.options.guiScale = guiScale;
				c.setScreen(new SwoopSettingsScreen(null, Hud.STYLE));
				break;
			case 262: shot(c, "hud-12-settings-hudstyle"); break;
			case 264:
				c.setScreen(null);
				Hud.STYLE.settings.kind.set("badge");
				for (HudModule m : Hud.all()) {
					m.setUserEnabled(true);
				}
				break;
			case 270: shot(c, "hud-13-ingame-badge"); break;
			case 272: Hud.STYLE.settings.kind.set("classic"); break;
			case 278: shot(c, "hud-14-ingame-classic"); break;
			case 280:
				Hud.STYLE.settings.kind.set("swoop");
				for (HudModule m : Hud.all()) {
					m.setUserEnabled(Arrays.asList("fps", "keystrokes", "cps", "armor", "potions", "coords").contains(m.id()));
				}
				log("combo " + Combat.combo() + ", reach " + Combat.lastReach(600000) + ", cps " + Clicks.left());
				SwoopMod.saveConfig();
				break;
			case 286: c.scheduleStop(); break;
			default: break;
		}
	}

	/** Every style, one per row, applied to a spread of elements. */
	private static final class StyleGrid extends net.minecraft.client.gui.screen.Screen {
		@Override
		public void render(int mouseX, int mouseY, float delta) {
			com.swoopclient.mc.gui.Draw.rect(0, 0, width, height, 0x50000000);
			HudModule[] cols = {Hud.FPS, Hud.CPS, Hud.PING, Hud.REACH, Hud.CLOCK, Hud.KEYSTROKES, Hud.COORDS, Hud.POTIONS, Hud.ARMOR};
			int[] widths = {64, 84, 64, 92, 56, 44, 118, 96, 60};
			StyleKind[] kinds = StyleKind.values();
			int rowH = (height - 16) / kinds.length;
			int cellH = rowH - 6;
			for (int r = 0; r < kinds.length; r++) {
				int y = 8 + r * rowH;
				com.swoopclient.mc.gui.Draw.rect(4, y - 2, width - 8, rowH - 2, r % 2 == 0 ? 0x30000000 : 0x18000000);
				com.swoopclient.mc.core.Mc.textWithShadow(textRenderer, kinds[r].label, 10, y + cellH / 2f - 4, com.swoopclient.common.Brand.ACCENT);
				int x = 70;
				Style.preview = kinds[r];
				try {
					for (int i = 0; i < cols.length; i++) {
						HudModule m = cols[i];
						float w = m.width(client, true);
						float h = m.height(client, true);
						float fit = Math.min(1f, Math.min((widths[i] - 6) / w, cellH / h));
						com.mojang.blaze3d.platform.GlStateManager.pushMatrix();
						com.mojang.blaze3d.platform.GlStateManager.translate(x, y + (cellH - h * fit) / 2f, 0);
						com.mojang.blaze3d.platform.GlStateManager.scale(fit, fit, 1);
						com.mojang.blaze3d.platform.GlStateManager.enableBlend();
						m.draw(client, true);
						com.mojang.blaze3d.platform.GlStateManager.popMatrix();
						x += widths[i];
					}
				} finally {
					Style.preview = null;
				}
			}
		}

		@Override
		public boolean shouldPauseGame() {
			return false;
		}
	}

	private static void hit(MinecraftClient c) {
		List<Entity> near = c.world.getEntitiesIn(c.player, com.swoopclient.mc.core.Mc.box(c.player).expand(4, 2, 4));
		for (Entity e : near) {
			if (e instanceof LivingEntity) {
				com.swoopclient.mc.core.Mc.swing(c.player);
				c.interactionManager.attackEntity(c.player, e);
				// Count as clicks too, the way a real click is counted.
				Clicks.onKey(-100);
				log("hit " + e.getClass().getSimpleName());
				return;
			}
		}
		log("nothing to hit");
	}

	private static void cmd(MinecraftClient c, String s) {
		c.player.sendChatMessage(s);
	}

	private static void shot(MinecraftClient c, String name) {
		Shots.save(c, name + ".png");
		log("saved " + name);
	}

	private static void log(String msg) {
		SwoopMod.LOGGER.info("[hud-autoshot] {}", msg);
	}
}
