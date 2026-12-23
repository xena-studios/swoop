package com.swoopclient.buildtools;

import net.fabricmc.mappingio.MappingReader;
import net.fabricmc.mappingio.adapter.MappingDstNsReorder;
import net.fabricmc.mappingio.adapter.MappingNsCompleter;
import net.fabricmc.mappingio.adapter.MappingNsRenamer;
import net.fabricmc.mappingio.adapter.MappingSourceNsSwitch;
import net.fabricmc.mappingio.format.MappingFormat;
import net.fabricmc.mappingio.format.tiny.Tiny2FileWriter;
import net.fabricmc.mappingio.tree.MemoryMappingTree;
import net.fabricmc.tinyremapper.OutputConsumerPath;
import net.fabricmc.tinyremapper.TinyRemapper;
import net.fabricmc.tinyremapper.TinyUtils;
import net.fabricmc.tinyremapper.extension.mixin.MixinExtension;

import java.io.Writer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Build-time tool for the Forge 1.8.9 jars (forge.gradle). Swoop's 1.8.9 sources use Legacy
 * Fabric's yarn names; Forge 1.8.9 runs with MCP class names and SRG member names. This builds a
 * named → srg mapping from Loom's merged mappings (official, intermediary, named) and MCP's
 * joined.srg (official → srg), then remaps the jar, including Mixin annotations and @Shadow
 * members, so no refmap is needed at run time.
 *
 * <p>Usage: RemapToSrg in.jar out.jar mappings.tiny joined.srg classpath-file
 */
public final class RemapToSrg {
	public static void main(String[] args) throws Exception {
		Path in = Paths.get(args[0]);
		Path out = Paths.get(args[1]);
		Path tiny = Paths.get(args[2]);
		Path srg = Paths.get(args[3]);
		List<Path> classpath = new ArrayList<>();
		for (String line : Files.readAllLines(Paths.get(args[4]))) {
			if (!line.isEmpty()) {
				classpath.add(Paths.get(line));
			}
		}

		// official -> intermediary, named; then add srg (also keyed by official).
		MemoryMappingTree tree = new MemoryMappingTree();
		MappingReader.read(tiny, MappingFormat.TINY_2_FILE, tree);
		Map<String, String> rename = new HashMap<>();
		rename.put("source", "official");
		rename.put("target", "srg");
		MemoryMappingTree srgTree = new MemoryMappingTree();
		MappingReader.read(srg, MappingFormat.SRG_FILE, srgTree);
		srgTree.accept(new MappingNsRenamer(tree, rename));

		// Write named -> srg, filling gaps (members MCP never renamed) with the official name.
		Path mappings = Files.createTempFile("swoop-named-srg", ".tiny");
		try (Writer w = Files.newBufferedWriter(mappings)) {
			// Fill srg from official first, then keep only srg (as the destination of named).
			tree.accept(new MappingSourceNsSwitch(
					new MappingNsCompleter(
							new MappingDstNsReorder(new Tiny2FileWriter(w, false), Collections.singletonList("srg")),
							Collections.singletonMap("srg", "official"), true),
					"named"));
		}

		TinyRemapper remapper = TinyRemapper.newRemapper()
				.withMappings(TinyUtils.createTinyMappingProvider(mappings, "named", "srg"))
				.extension(new MixinExtension())
				.renameInvalidLocals(false)
				.ignoreConflicts(true)
				.build();
		Files.deleteIfExists(out);
		try (OutputConsumerPath output = new OutputConsumerPath.Builder(out).build()) {
			output.addNonClassFiles(in);
			remapper.readInputs(in);
			remapper.readClassPath(classpath.toArray(new Path[0]));
			remapper.apply(output);
		} finally {
			remapper.finish();
			Files.deleteIfExists(mappings);
		}
		System.out.println("Remapped " + in.getFileName() + " -> " + out.getFileName() + " (named -> srg)");
	}

	private RemapToSrg() {}
}
