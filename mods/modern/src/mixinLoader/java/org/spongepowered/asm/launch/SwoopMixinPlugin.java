package org.spongepowered.asm.launch;

import com.swoopclient.mixinloader.SwoopMixinService;
import cpw.mods.modlauncher.serviceapi.ILaunchPluginService;
import org.objectweb.asm.ClassReader;
import org.objectweb.asm.Type;
import org.objectweb.asm.tree.ClassNode;
import org.spongepowered.asm.service.IClassBytecodeProvider;
import org.spongepowered.asm.service.MixinService;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;

/**
 * Hands each class the game loads to Mixin, through ModLauncher 2's launch plugin API (no "reason"
 * argument: every call is a real class load). Mixin reads other classes (targets' parents, the
 * mixins themselves) as plain bytes from the jars and class path instead of through ModLauncher,
 * so reading one never counts as loading it, and no other transformer runs on a mixin class.
 */
public final class SwoopMixinPlugin implements ILaunchPluginService, IClassBytecodeProvider {
	private static final String LOADING = "classloading";
	final List<IClassProcessor> processors = new ArrayList<IClassProcessor>();

	@Override
	public String name() {
		return "mixin";
	}

	@Override
	public EnumSet<Phase> handlesClass(Type classType, boolean isEmpty) {
		EnumSet<Phase> phases = EnumSet.noneOf(Phase.class);
		for (IClassProcessor p : processors) {
			EnumSet<Phase> wanted = p.handlesClass(classType, isEmpty, LOADING);
			if (wanted != null) { // the class tracker answers null: it only watches
				phases.addAll(wanted);
			}
		}
		return phases;
	}

	@Override
	public boolean processClass(Phase phase, ClassNode classNode, Type classType) {
		boolean changed = false;
		for (IClassProcessor p : processors) {
			changed |= p.processClass(phase, classNode, classType, LOADING);
		}
		return changed;
	}

	@Override
	public ClassNode getClassNode(String name) throws ClassNotFoundException, IOException {
		return getClassNode(name, true);
	}

	@Override
	public ClassNode getClassNode(String name, boolean runTransformers) throws ClassNotFoundException, IOException {
		String path = name.replace('.', '/') + ".class";
		byte[] bytes = ((SwoopMixinService) MixinService.getService()).readFromJars(path);
		if (bytes == null) {
			bytes = read(Thread.currentThread().getContextClassLoader(), path);
		}
		if (bytes == null) {
			bytes = read(ClassLoader.getSystemClassLoader(), path);
		}
		if (bytes == null) {
			throw new ClassNotFoundException(name);
		}
		ClassNode node = new ClassNode();
		new ClassReader(bytes).accept(node, ClassReader.EXPAND_FRAMES);
		return node;
	}

	private static byte[] read(ClassLoader loader, String path) throws IOException {
		if (loader == null) {
			return null;
		}
		try (InputStream in = loader.getResourceAsStream(path)) {
			return in == null ? null : readAll(in);
		}
	}

	static byte[] readAll(InputStream in) throws IOException {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		byte[] buf = new byte[8192];
		for (int n; (n = in.read(buf)) > 0; ) {
			out.write(buf, 0, n);
		}
		return out.toByteArray();
	}
}
