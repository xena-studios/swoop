// Forge variant: Mixin 0.7.11 (Forge 1.8.9 to 1.11.2) uses its own relocated ASM in this
// interface; Mixin 0.8 (Forge 1.12.2) uses ASM itself.
package com.swoopclient.mc.perf;

import com.swoopclient.mc.core.BuildFlags;
//? if >=1.12 {
/*import org.objectweb.asm.tree.ClassNode;
*///?} else {
import org.spongepowered.asm.lib.tree.ClassNode;
//?}
import org.spongepowered.asm.mixin.extensibility.IMixinConfigPlugin;
import org.spongepowered.asm.mixin.extensibility.IMixinInfo;

import java.util.List;
import java.util.Set;

/** Skips the performance and renderer mixins when OptiFine or another renderer is installed (see {@link OptiFine}). */
public final class PerfMixinPlugin implements IMixinConfigPlugin {
	@Override
	public void onLoad(String mixinPackage) {
	}

	@Override
	public String getRefMapperConfig() {
		return null;
	}

	@Override
	public boolean shouldApplyMixin(String targetClassName, String mixinClassName) {
		// Dev builds: the benchmark still runs next to OptiFine, with Swoop's modules
		// standing aside (docs/perf.md, "Against other mods").
		if (BuildFlags.DEV && mixinClassName.endsWith(".PerfMinecraftClientMixin") && com.swoopclient.mc.perf.dev.BenchFlag.on()) {
			return true;
		}
		if (OptiFine.ANGELICA && !OptiFine.PRESENT) {
			// The benchmark's hooks (dev builds) and the culling flags; nothing that draws.
			String name = mixinClassName.substring(mixinClassName.lastIndexOf('.') + 1);
			return name.equals("PerfMinecraftClientMixin") || name.equals("PerfGameRendererMixin")
					|| name.equals("PerfServerMixin") || name.equals("WorldRendererAccessor")
					|| name.endsWith("CullableMixin");
		}
		if (OptiFine.VINTAGEFIX && mixinClassName.endsWith(".ChunkOcclusionDataBuilderMixin")) {
			return false; // VintageFix does the same in the same method
		}
		return !OptiFine.PRESENT && OptiFine.RENDERER == null;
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
	}
}
