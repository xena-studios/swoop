package com.swoopclient.mc.cosmetics;

import com.swoopclient.common.emote.Emote;
import com.swoopclient.common.emote.Emotes;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.social.SwoopSocial;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.social.Social;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.render.entity.model.BiPedModel;
import net.minecraft.entity.player.PlayerEntity;
import org.lwjgl.input.Keyboard;

import java.util.UUID;

/**
 * Emotes (docs/core-social.md, "Emotes"): the key and its wheel ({@link EmoteScreen}), yours and
 * your Swoop friends' ({@link SwoopSocial#emotes}), and the pose on the player's model
 * ({@code EmotePoseMixin}). Part of the Cosmetics module, so a server that turns that off turns
 * these off too. While yours plays from first person, the camera looks at you from the front.
 */
public final class Emoting {
	/**
	 * H with the full mod; in other modpacks no key by default, as with Core's others. Looks for the
	 * full mod's mixin list, as Forge makes the game's options before it lists the mods.
	 */
	public static final KeyBinding KEY = new KeyBinding("Emotes",
			Emoting.class.getClassLoader().getResource("swoop.mixins.json") != null
					? Keyboard.KEY_H : Keyboard.KEY_NONE, "Swoop");
	private static final int FIRST_PERSON = 0;
	private static final int FRONT = 2;

	public static BoolSetting show;
	private static final float[] ANGLES = new float[Emote.ANGLES];
	/** Yours moved the camera to the front; it goes back when the emote ends. */
	private static boolean turned;

	private Emoting() {
	}

	static void register() {
		show = Cosmetics.module.add(new BoolSetting("emotes", "Show emotes", true)
				.describe("Yours and your friends'."));
	}

	/** Whether emotes play here: the Cosmetics module (and the server's policy) and "Show emotes". */
	public static boolean on() {
		return show != null && Cosmetics.module.isActive() && show.isOn();
	}

	private static Emotes emotes() {
		SwoopSocial social = Social.get();
		return social == null ? null : social.emotes();
	}

	/** Every client tick. */
	public static void tick(MinecraftClient client) {
		while (KEY.wasPressed()) {
			if (client.currentScreen == null && client.player != null && on()) {
				client.setScreen(new EmoteScreen());
			}
		}
		Emotes emotes = emotes();
		if (emotes == null || (emotes.isEmpty() && !turned)) {
			return;
		}
		if (client.player == null || client.world == null) {
			emotes.clear();
			turned = false;
			return;
		}
		long now = System.currentTimeMillis();
		for (Object o : client.world.playerEntities) { // a raw collection on 1.7.10
			PlayerEntity p = (PlayerEntity) o;
			UUID uuid = Social.uuid(p);
			if (uuid != null) {
				emotes.at(uuid, p.x, p.y, p.z, now);
			}
		}
		if (!turned) {
			return;
		}
		if (camera(client) != FRONT) {
			turned = false; // the player picked another view
			if (camera(client) == FIRST_PERSON) {
				emotes.stop(Social.uuid(client.player), now);
			}
		} else if (!on() || !emotes.isPlaying(Social.uuid(client.player))) {
			turned = false;
			camera(client, FIRST_PERSON);
		}
	}

	/** Plays yours, and shows it to friends in game. */
	public static void play(Emote emote) {
		MinecraftClient client = MinecraftClient.getInstance();
		SwoopSocial social = Social.get();
		if (social == null || client.player == null || !on()
				|| !social.emote(Social.uuid(client.player), emote, System.currentTimeMillis())) {
			return;
		}
		if (camera(client) == FIRST_PERSON) {
			turned = true;
			camera(client, FRONT);
		}
	}

	/** Called as a player's model is posed, after the game's own pose. */
	public static void pose(BiPedModel m, Object player) {
		Emotes emotes = emotes();
		UUID uuid = Social.uuid(player);
		if (uuid == null || emotes == null || emotes.isEmpty() || !on()) {
			return;
		}
		float[] a = ANGLES;
		a[Emote.HEAD_X] = m.head.posX;
		a[Emote.HEAD_Y] = m.head.posY;
		a[Emote.RIGHT_ARM_X] = m.rightArm.posX;
		a[Emote.RIGHT_ARM_Y] = m.rightArm.posY;
		a[Emote.RIGHT_ARM_Z] = m.rightArm.posZ;
		a[Emote.LEFT_ARM_X] = m.leftArm.posX;
		a[Emote.LEFT_ARM_Y] = m.leftArm.posY;
		a[Emote.LEFT_ARM_Z] = m.leftArm.posZ;
		a[Emote.RIGHT_LEG_X] = m.rightLeg.posX;
		a[Emote.LEFT_LEG_X] = m.leftLeg.posX;
		if (!emotes.pose(uuid, System.currentTimeMillis(), a)) {
			return;
		}
		m.head.posX = a[Emote.HEAD_X];
		m.head.posY = a[Emote.HEAD_Y];
		m.rightArm.posX = a[Emote.RIGHT_ARM_X];
		m.rightArm.posY = a[Emote.RIGHT_ARM_Y];
		m.rightArm.posZ = a[Emote.RIGHT_ARM_Z];
		m.leftArm.posX = a[Emote.LEFT_ARM_X];
		m.leftArm.posY = a[Emote.LEFT_ARM_Y];
		m.leftArm.posZ = a[Emote.LEFT_ARM_Z];
		m.rightLeg.posX = a[Emote.RIGHT_LEG_X];
		m.leftLeg.posX = a[Emote.LEFT_LEG_X];
		// The hat layer is its own part here, and the game has already copied the head's angles to it.
		m.hat.posX = m.head.posX;
		m.hat.posY = m.head.posY;
	}

	/** The view: 0 first person, 1 from behind, 2 from the front (F5's order). */
	private static int camera(MinecraftClient client) {
		return client.options.perspective;
	}

	private static void camera(MinecraftClient client, int view) {
		client.options.perspective = view;
	}
}
