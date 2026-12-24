// Forge variant: Mixin 0.7.11 (Forge 1.8.9 to 1.11.2) uses its own relocated ASM in this
// interface; Mixin 0.8 (Forge 1.12.2) uses ASM itself.
package com.swoopclient.mc.core;

//? if >=1.12 {
/*import org.objectweb.asm.tree.AbstractInsnNode;
import org.objectweb.asm.tree.AnnotationNode;
import org.objectweb.asm.tree.ClassNode;
import org.objectweb.asm.tree.MethodInsnNode;
import org.objectweb.asm.tree.MethodNode;
*///?} else {
import org.spongepowered.asm.lib.tree.AbstractInsnNode;
import org.spongepowered.asm.lib.tree.AnnotationNode;
import org.spongepowered.asm.lib.tree.ClassNode;
import org.spongepowered.asm.lib.tree.MethodInsnNode;
import org.spongepowered.asm.lib.tree.MethodNode;
//?}
import org.spongepowered.asm.mixin.extensibility.IMixinConfigPlugin;
import org.spongepowered.asm.mixin.extensibility.IMixinInfo;

import java.util.List;
import java.util.Set;

/**
 * For the mixin configs of things that only change how the game looks (cosmetics, badges, 3D
 * skins). Those configs aren't required: where another mod changed the code a hook goes into, the
 * game starts without that hook instead of stopping. Mixin says nothing about a hook that found no
 * place, so this logs one line. In dev builds it stops the game, so our own mistakes still show.
 */
public final class OptionalMixins implements IMixinConfigPlugin {
	private static final String INJECTORS = "Lorg/spongepowered/asm/mixin/injection/";

	@Override
	public void onLoad(String mixinPackage) {
	}

	@Override
	public String getRefMapperConfig() {
		return null;
	}

	@Override
	public boolean shouldApplyMixin(String targetClassName, String mixinClassName) {
		return true;
	}

	@Override
	public void acceptTargets(Set<String> myTargets, Set<String> otherTargets) {
	}

	@Override
	public List<String> getMixins() {
		return null;
	}

	@Override
	public void preApply(String targetClassName, ClassNode targetClass, String mixinClassName, IMixinInfo mixinInfo) {
	}

	@Override
	public void postApply(String targetClassName, ClassNode targetClass, String mixinClassName, IMixinInfo mixinInfo) {
		for (MethodNode hook : mixinInfo.getClassNode(0).methods) {
			if (!injects(hook) || called(targetClass, hook.name)) {
				continue;
			}
			String message = "Swoop: " + mixinInfo.getName() + " doesn't fit " + targetClassName
					+ " here (another mod may have changed it), so what it draws is off";
			if (BuildFlags.DEV) {
				throw new AssertionError(message + ": " + hook.name);
			}
			org.apache.logging.log4j.LogManager.getLogger("Swoop").warn(message);
			return;
		}
	}

	private static boolean injects(MethodNode method) {
		if (method.visibleAnnotations != null) {
			for (AnnotationNode a : method.visibleAnnotations) {
				if (a.desc.startsWith(INJECTORS)) {
					return true;
				}
			}
		}
		return false;
	}

	/** Whether anything in the class calls the hook. Mixin adds its own parts before or after the hook's name. */
	private static boolean called(ClassNode target, String hook) {
		for (MethodNode m : target.methods) {
			for (AbstractInsnNode i = m.instructions.getFirst(); i != null; i = i.getNext()) {
				if (i instanceof MethodInsnNode && ((MethodInsnNode) i).owner.equals(target.name)
						&& ("$" + ((MethodInsnNode) i).name + "$").contains("$" + hook + "$")) {
					return true;
				}
			}
		}
		return false;
	}
}
