package com.swoopclient.mc.cosmetics;

import com.swoopclient.common.emote.Emote;
import com.swoopclient.common.emote.Emotes;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.social.SwoopSocial;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.loader.LoaderImpl;
import com.swoopclient.mc.platform.Keys;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.social.Social;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.HumanoidModel;

/**
 * Emotes (docs/core-social.md, "Emotes"): the key and its wheel ({@link EmoteScreen}), yours and
 * your Swoop friends' ({@link SwoopSocial#emotes}), and the pose on the player's model
 * ({@code EmotePoseMixin}). Part of the Cosmetics module, so a server that turns that off turns
 * these off too. While yours plays from first person, the camera looks at you from the front.
 */
public final class Emoting {
	/** H with the full mod; in other modpacks no key by default, as with Core's others. */
	public static final KeyMapping KEY = Mc.key("Emotes", LoaderImpl.isModLoaded("swoop") ? Keys.H : -1);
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
		SwoopCore.addKey(KEY);
		SwoopCore.onTick(Emoting::tick);
	}

	/** Whether emotes play here: the Cosmetics module (and the server's policy) and "Show emotes". */
	public static boolean on() {
		return show != null && Cosmetics.module.isActive() && show.isOn();
	}

	private static Emotes emotes() {
		SwoopSocial social = Social.get();
		return social == null ? null : social.emotes();
	}

	private static void tick(Minecraft client) {
		while (KEY.consumeClick()) {
			if (Mc.screen() == null && client.player != null && on()) {
				Mc.setScreen(new EmoteScreen());
			}
		}
		Emotes emotes = emotes();
		if (emotes == null || (emotes.isEmpty() && !turned)) {
			return;
		}
		if (client.player == null || client.level == null) {
			emotes.clear();
			turned = false;
			return;
		}
		long now = System.currentTimeMillis();
		for (net.minecraft.world.entity.Entity e : Mc.players()) {
			emotes.at(e.getUUID(), Mc.x(e), Mc.y(e), Mc.z(e), now);
		}
		if (!turned) {
			return;
		}
		if (camera(client) != FRONT) {
			turned = false; // the player picked another view
			if (camera(client) == FIRST_PERSON) {
				emotes.stop(client.player.getUUID(), now);
			}
		} else if (!on() || !emotes.isPlaying(client.player.getUUID())) {
			turned = false;
			camera(client, FIRST_PERSON);
		}
	}

	/** Plays yours, and shows it to friends in game. */
	public static void play(Emote emote) {
		Minecraft client = Mc.client();
		SwoopSocial social = Social.get();
		if (social == null || client.player == null || !on()
				|| !social.emote(client.player.getUUID(), emote, System.currentTimeMillis())) {
			return;
		}
		if (camera(client) == FIRST_PERSON) {
			turned = true;
			camera(client, FRONT);
		}
	}

	/** Called as a player's model is posed, after the game's own pose. */
	//? if >=1.14 {
	public static void pose(HumanoidModel<?> m, net.minecraft.world.entity.Entity player) {
	//?} else {
	/*public static void pose(HumanoidModel m, net.minecraft.world.entity.Entity player) {
	*///?}
		Emotes emotes = emotes();
		if (player == null || emotes == null || emotes.isEmpty() || !on()) {
			return;
		}
		float[] a = ANGLES;
		a[Emote.HEAD_X] = m.head.xRot;
		a[Emote.HEAD_Y] = m.head.yRot;
		a[Emote.RIGHT_ARM_X] = m.rightArm.xRot;
		a[Emote.RIGHT_ARM_Y] = m.rightArm.yRot;
		a[Emote.RIGHT_ARM_Z] = m.rightArm.zRot;
		a[Emote.LEFT_ARM_X] = m.leftArm.xRot;
		a[Emote.LEFT_ARM_Y] = m.leftArm.yRot;
		a[Emote.LEFT_ARM_Z] = m.leftArm.zRot;
		a[Emote.RIGHT_LEG_X] = m.rightLeg.xRot;
		a[Emote.LEFT_LEG_X] = m.leftLeg.xRot;
		if (!emotes.pose(player.getUUID(), System.currentTimeMillis(), a)) {
			return;
		}
		m.head.xRot = a[Emote.HEAD_X];
		m.head.yRot = a[Emote.HEAD_Y];
		m.rightArm.xRot = a[Emote.RIGHT_ARM_X];
		m.rightArm.yRot = a[Emote.RIGHT_ARM_Y];
		m.rightArm.zRot = a[Emote.RIGHT_ARM_Z];
		m.leftArm.xRot = a[Emote.LEFT_ARM_X];
		m.leftArm.yRot = a[Emote.LEFT_ARM_Y];
		m.leftArm.zRot = a[Emote.LEFT_ARM_Z];
		m.rightLeg.xRot = a[Emote.RIGHT_LEG_X];
		m.leftLeg.xRot = a[Emote.LEFT_LEG_X];
		//? if <1.21.2 {
		/*// The hat layer is its own part here, and the game has already copied the head's angles to it.
		m.hat.xRot = m.head.xRot;
		m.hat.yRot = m.head.yRot;
		*///?}
	}

	/** The view: 0 first person, 1 from behind, 2 from the front (F5's order). */
	private static int camera(Minecraft client) {
		//? if >=1.16 {
		return client.options.getCameraType().ordinal();
		//?} else {
		/*return client.options.thirdPersonView;
		*///?}
	}

	private static void camera(Minecraft client, int view) {
		//? if >=1.16 {
		client.options.setCameraType(net.minecraft.client.CameraType.values()[view]);
		//?} else {
		/*client.options.thirdPersonView = view;
		*///?}
	}
}
