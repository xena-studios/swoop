package com.swoopclient.mc.perf.mixin;

import com.swoopclient.mc.perf.Perf;
import net.minecraft.client.font.TextRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

import java.util.Locale;

/**
 * perf.memory: for every § formatting code, vanilla lowercased the whole string to read one
 * character. Here only that character is lowercased (same result for every formatting code).
 */
@Mixin(TextRenderer.class)
public abstract class TextRendererMixin {
	// 1.8.7-1.8.9 lowercase with Locale.ENGLISH, 1.8.2-1.8.6 with the default locale (the same
	// jar runs on both): one of these two applies.
	@Redirect(method = "draw(Ljava/lang/String;Z)V", require = 0, at = @At(value = "INVOKE", target = "Ljava/lang/String;toLowerCase(Ljava/util/Locale;)Ljava/lang/String;"))
	private String swoopPerf$noWholeLowercase(String text, Locale locale) {
		return Perf.memory() ? text : text.toLowerCase(locale);
	}

	@Redirect(method = "draw(Ljava/lang/String;Z)V", require = 0, at = @At(value = "INVOKE", target = "Ljava/lang/String;toLowerCase()Ljava/lang/String;"))
	private String swoopPerf$noWholeLowercaseOld(String text) {
		return Perf.memory() ? text : text.toLowerCase();
	}

	/** The formatting-code lookup right after: lowercase just the code character. */
	@Redirect(method = "draw(Ljava/lang/String;Z)V", at = @At(value = "INVOKE", target = "Ljava/lang/String;indexOf(I)I", ordinal = 0))
	private int swoopPerf$codeIndex(String codes, int c) {
		return codes.indexOf(Perf.memory() ? Character.toLowerCase((char) c) : c);
	}
}
