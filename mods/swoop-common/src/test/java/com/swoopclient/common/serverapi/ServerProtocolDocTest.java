package com.swoopclient.common.serverapi;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import com.swoopclient.common.hud.InfoElement;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** docs/server-protocol.md lists the modules a server can turn off: the mods must agree with it. */
class ServerProtocolDocTest {
	private static final Pattern ID = Pattern.compile("`([a-z]+)`");
	private static final Pattern MODULE = Pattern.compile("(?:new Module|super)\\(\"([a-z]+)\"");

	@Test
	void everyListedModuleCanBeTurnedOff() throws IOException {
		Set<String> listed = listed();
		assertTrue(listed.contains("togglesprint") && listed.contains("waypoints"), "found " + listed);
		for (String tree : new String[] {"swoop-1.8.9", "modern"}) {
			Set<String> blockable = new TreeSet<String>();
			Set<String> not = new TreeSet<String>();
			for (Path p : sources(new File("../" + tree + "/src/main/java/com/swoopclient/mc"))) {
				modules(new String(Files.readAllBytes(p), StandardCharsets.UTF_8), blockable, not);
			}
			for (InfoElement e : InfoElement.values()) { // made from the shared list, not by name
				(e.serverBlockable ? blockable : not).add(e.id);
			}
			Set<String> missing = new TreeSet<String>(listed);
			missing.removeAll(blockable);
			assertEquals(new TreeSet<String>(), missing, "listed, but a server can't turn them off in " + tree);
			Set<String> both = new TreeSet<String>(listed);
			both.retainAll(not);
			assertEquals(new TreeSet<String>(), both, "marked notServerBlockable in " + tree);
		}
	}

	/** The ids in the first paragraph under "Module ids". */
	private static Set<String> listed() throws IOException {
		String doc = new String(Files.readAllBytes(new File("../../docs/server-protocol.md").toPath()), StandardCharsets.UTF_8);
		String part = doc.substring(doc.indexOf("### Module ids") + 14).trim();
		Matcher m = ID.matcher(part.substring(0, part.indexOf("\n\n")));
		Set<String> out = new TreeSet<String>();
		while (m.find()) {
			out.add(m.group(1));
		}
		return out;
	}

	private static List<Path> sources(File dir) throws IOException {
		try (Stream<Path> files = Files.walk(dir.toPath())) {
			return files.filter(p -> p.toString().endsWith(".java")).collect(Collectors.toList());
		}
	}

	/** The modules a source file makes: by "new Module(...)...;" or in a module class's constructor. */
	private static void modules(String src, Set<String> blockable, Set<String> not) {
		Matcher m = MODULE.matcher(src);
		while (m.find()) {
			String end = m.group().startsWith("super") ? "\n\t}" : ";\n";
			int to = src.indexOf(end, m.end());
			boolean blocked = src.substring(m.end(), to < 0 ? src.length() : to).contains("notServerBlockable()");
			(blocked ? not : blockable).add(m.group(1));
		}
	}
}
