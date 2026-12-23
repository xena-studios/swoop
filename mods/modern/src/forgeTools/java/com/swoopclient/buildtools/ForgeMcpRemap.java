package com.swoopclient.buildtools;

import net.fabricmc.mappingio.MappingReader;
import net.fabricmc.mappingio.adapter.MappingDstNsReorder;
import net.fabricmc.mappingio.adapter.MappingNsCompleter;
import net.fabricmc.mappingio.adapter.MappingNsRenamer;
import net.fabricmc.mappingio.adapter.MappingSourceNsSwitch;
import net.fabricmc.mappingio.format.MappingFormat;
import net.fabricmc.mappingio.format.tiny.Tiny2FileWriter;
import net.fabricmc.mappingio.tree.MappingTree;
import net.fabricmc.mappingio.tree.MemoryMappingTree;
import net.fabricmc.tinyremapper.OutputConsumerPath;
import net.fabricmc.tinyremapper.TinyRemapper;
import net.fabricmc.tinyremapper.TinyUtils;
import net.fabricmc.tinyremapper.extension.mixin.MixinExtension;
import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.commons.ClassRemapper;
import org.objectweb.asm.commons.Remapper;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.Writer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

/**
 * Build-time tool for the Forge nodes built with Loom (build.forge-loom.gradle.kts) whose Forge
 * runs with SRG names: 1.15.2-1.16.5 (MCP class names, SRG members) and 1.20.2-1.20.4 (Mojang
 * class names, SRG members). Their Forge jars use the same names; Swoop's sources use Mojang's. Loom provides the game with Mojang names (official, intermediary,
 * named); MCPConfig's joined.tsrg gives official -> srg. Two modes:
 *
 * <ul>
 *   <li>{@code api in.jar out.jar mappings.tiny joined.tsrg}: Forge's universal jar srg -> named, to
 *   compile against. SRG member names are unique, so members are renamed by name alone (Forge's
 *   classes override game methods whose classes aren't on hand here).</li>
 *   <li>{@code mod in.jar out.jar mappings.tiny joined.tsrg classpath-file}: Swoop's jar named ->
 *   srg, Mixin annotations and @Shadow members included, so no refmap is needed at run time.</li>
 * </ul>
 */
public final class ForgeMcpRemap {
	/** SRG member names: func_1234_a / field_1234_a before 1.17, m_1234_ / f_1234_ after. */
	private static final Pattern SRG_METHOD = Pattern.compile("(func_\\d+_[a-z]+_?|m_\\d+_)");
	private static final Pattern SRG_FIELD = Pattern.compile("(field_\\d+_[a-z]+_?|f_\\d+_)");

	public static void main(String[] args) throws Exception {
		String mode = args[0];
		Path in = Paths.get(args[1]);
		Path out = Paths.get(args[2]);
		MemoryMappingTree tree = tree(Paths.get(args[3]), Paths.get(args[4]));
		Files.deleteIfExists(out);
		if (mode.equals("api")) {
			api(tree, in, out);
		} else {
			List<Path> classpath = new ArrayList<>();
			for (String line : Files.readAllLines(Paths.get(args[5]))) {
				if (!line.isEmpty() && Files.exists(Paths.get(line))) {
					classpath.add(Paths.get(line));
				}
			}
			mod(tree, in, out, classpath);
		}
		System.out.println("Remapped " + in.getFileName() + " -> " + out.getFileName() + " (" + mode + ")");
	}

	/** official -> intermediary, named (Loom), plus srg (MCPConfig), gaps in srg filled from official. */
	private static MemoryMappingTree tree(Path tiny, Path tsrg) throws Exception {
		MemoryMappingTree base = new MemoryMappingTree();
		MappingReader.read(tiny, MappingFormat.TINY_2_FILE, base);
		// TSRG (1.14-1.16: source -> target) or TSRG2 (1.17+: obf, srg, id).
		Map<String, String> rename = new HashMap<>();
		rename.put("source", "official");
		rename.put("obf", "official");
		rename.put("target", "srg");
		MemoryMappingTree srg = new MemoryMappingTree();
		MappingReader.read(tsrg, srg);
		srg.accept(new MappingNsRenamer(base, rename));
		MemoryMappingTree full = new MemoryMappingTree();
		base.accept(new MappingNsCompleter(full, Collections.singletonMap("srg", "official"), true));
		// From 1.17 Forge runs with Mojang class names and SRG member names only; TSRG2's srg
		// class names (net/minecraft/src/C_1234_) aren't used at run time.
		int srgNs = full.getNamespaceId("srg");
		int namedNs = full.getNamespaceId("named");
		for (MappingTree.ClassMapping c : full.getClasses()) {
			String name = c.getName(srgNs);
			if (name != null && name.startsWith("net/minecraft/src/C_") && c.getName(namedNs) != null) {
				c.setDstName(c.getName(namedNs), srgNs);
			}
		}
		return full;
	}

	private static void api(MemoryMappingTree tree, Path in, Path out) throws Exception {
		int srg = tree.getNamespaceId("srg");
		int named = tree.getNamespaceId("named");
		Map<String, String> classes = new HashMap<>();
		Map<String, String> methods = new HashMap<>();
		Map<String, String> fields = new HashMap<>();
		for (MappingTree.ClassMapping c : tree.getClasses()) {
			String from = c.getName(srg);
			String to = c.getName(named);
			if (from != null && to != null) {
				classes.put(from, to);
			}
			for (MappingTree.MethodMapping m : c.getMethods()) {
				String f = m.getName(srg);
				if (f != null && SRG_METHOD.matcher(f).matches() && m.getName(named) != null) {
					methods.put(f, m.getName(named));
				}
			}
			for (MappingTree.FieldMapping m : c.getFields()) {
				String f = m.getName(srg);
				if (f != null && SRG_FIELD.matcher(f).matches() && m.getName(named) != null) {
					fields.put(f, m.getName(named));
				}
			}
		}
		Remapper remapper = new Remapper() {
			@Override
			public String map(String internalName) {
				return classes.getOrDefault(internalName, internalName);
			}

			@Override
			public String mapMethodName(String owner, String name, String descriptor) {
				return methods.getOrDefault(name, name);
			}

			@Override
			public String mapFieldName(String owner, String name, String descriptor) {
				return fields.getOrDefault(name, name);
			}
		};
		try (ZipFile zip = new ZipFile(in.toFile()); ZipOutputStream zos = new ZipOutputStream(Files.newOutputStream(out))) {
			Enumeration<? extends ZipEntry> entries = zip.entries();
			while (entries.hasMoreElements()) {
				ZipEntry e = entries.nextElement();
				if (e.isDirectory() || e.getName().startsWith("META-INF/")) {
					continue;
				}
				byte[] bytes = read(zip.getInputStream(e));
				String name = e.getName();
				if (name.endsWith(".class")) {
					ClassReader reader = new ClassReader(bytes);
					ClassWriter writer = new ClassWriter(0);
					reader.accept(new ClassRemapper(writer, remapper), 0);
					bytes = writer.toByteArray();
					name = remapper.map(name.substring(0, name.length() - 6)) + ".class";
				}
				zos.putNextEntry(new ZipEntry(name));
				zos.write(bytes);
				zos.closeEntry();
			}
		}
	}

	private static void mod(MemoryMappingTree tree, Path in, Path out, List<Path> classpath) throws Exception {
		Path mappings = Files.createTempFile("swoop-named-srg", ".tiny");
		try (Writer w = Files.newBufferedWriter(mappings)) {
			tree.accept(new MappingSourceNsSwitch(
					new MappingDstNsReorder(new Tiny2FileWriter(w, false), Collections.singletonList("srg")), "named"));
		}
		TinyRemapper remapper = TinyRemapper.newRemapper()
				.withMappings(TinyUtils.createTinyMappingProvider(mappings, "named", "srg"))
				.extension(new MixinExtension())
				.renameInvalidLocals(false)
				.ignoreConflicts(true)
				.build();
		try (OutputConsumerPath output = new OutputConsumerPath.Builder(out).build()) {
			output.addNonClassFiles(in);
			remapper.readInputs(in);
			remapper.readClassPath(classpath.toArray(new Path[0]));
			remapper.apply(output);
		} finally {
			remapper.finish();
			Files.deleteIfExists(mappings);
		}
	}

	private static byte[] read(InputStream in) throws Exception {
		try (InputStream s = in; ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
			byte[] buf = new byte[8192];
			for (int n; (n = s.read(buf)) > 0; ) {
				bytes.write(buf, 0, n);
			}
			return bytes.toByteArray();
		}
	}

	private ForgeMcpRemap() {}
}
