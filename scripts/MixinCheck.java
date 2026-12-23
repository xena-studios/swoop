import org.objectweb.asm.*;
import org.objectweb.asm.commons.ClassRemapper;
import org.objectweb.asm.commons.Remapper;
import org.objectweb.asm.tree.*;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;

/**
 * Static check of Swoop's mixins against a Minecraft jar (Mojang names).
 *   scripts/modern-mixincheck.sh <node>   (or: java -cp asm.jar:asm-tree.jar MixinCheck.java <classes dir> <named jar> [resources dir])
 * Reports: missing target classes, handler target methods that don't exist, @Inject handlers whose
 * parameters don't start with the target's, @At INVOKE/FIELD targets absent from the target
 * method's bytecode (and how many times they occur vs. the ordinal), missing @Shadow members and
 * @Accessor/@Invoker targets.
 *
 * Version gates: a node's jar runs on every game version its mod.mc_dep range names (the 1.16.5
 * jar on 1.16 to 1.16.5), and a hook with require = 0 may be written for another version in that
 * range. When such a hook doesn't apply to the node's own game, it's checked again against each
 * other release in the range: Mojang's client jar, remapped to intermediary names, against the
 * node's remapped jar (26.1 and later aren't obfuscated and need neither). It passes if it applies
 * on at least one of them and is reported if it applies on none. Hooks that Stonecutter comments
 * gate out of a node aren't compiled there, and mixins that mixinSince/mixinBefore leave out
 * aren't in its *.mixins.json, so neither is checked there.
 *   extra options: --game <version> --range "<mc_dep>" --remapped <jar> --manifest <Mojang version manifest> --cache <dir>
 */
public class MixinCheck {
	static Map<String, ClassNode> mc = new HashMap<>();
	static ZipFile mcJar;
	/** Set while checking against another version's obfuscated jar: its names to intermediary. */
	static Intermediary remap;
	static int problems;
	/** Collects reports instead of printing them (while a require = 0 hook is tried). */
	static List<String> quiet;
	static Map<String, String> opts = new HashMap<>();

	/** A require = 0 hook that doesn't apply to the node's own game, with what was found. */
	record Deferred(ClassNode cn, MethodNode handler, String kind, List<String> problems) {
	}

	static List<Deferred> deferred = new ArrayList<>();

	public static void main(String[] argv) throws Exception {
		List<String> args = new ArrayList<>();
		for (int i = 0; i < argv.length; i++) {
			if (argv[i].startsWith("--")) opts.put(argv[i].substring(2), argv[++i]);
			else args.add(argv[i]);
		}
		Path classes = Paths.get(args.get(0));
		mcJar = new ZipFile(args.get(1));
		List<Path> files = new ArrayList<>();
		try (var s = Files.walk(classes)) {
			s.filter(p -> p.toString().endsWith(".class") && p.toString().contains("/mixin/")).forEach(files::add);
		}
		Collections.sort(files);
		// Optional third argument: the node's resources dir; only mixins its *.mixins.json list are checked.
		Set<String> listed = null;
		if (args.size() > 2) {
			listed = new HashSet<>();
			try (var s = Files.list(Paths.get(args.get(2)))) {
				for (Path j : (Iterable<Path>) s.filter(p -> p.toString().endsWith(".mixins.json"))::iterator) {
					String text = Files.readString(j);
					java.util.regex.Matcher pm = java.util.regex.Pattern.compile("\"package\"\\s*:\\s*\"([^\"]+)\"").matcher(text);
					String pkg = pm.find() ? pm.group(1).replace('.', '/') : "";
					java.util.regex.Matcher am = java.util.regex.Pattern.compile("\"(client|mixins|server)\"\\s*:\\s*\\[([^\\]]*)\\]").matcher(text);
					while (am.find()) {
						java.util.regex.Matcher nm = java.util.regex.Pattern.compile("\"([^\"]+)\"").matcher(am.group(2));
						while (nm.find()) listed.add(pkg + "/" + nm.group(1).replace('.', '/'));
					}
				}
			}
			System.out.println("mixins listed: " + listed.size());
		}
		int checked = 0;
		for (Path f : files) {
			ClassNode cn = read(Files.readAllBytes(f));
			if (listed != null && !listed.contains(cn.name)) continue;
			checked++;
			List<String> targets = mixinTargets(cn);
			if (targets == null) continue;
			for (String t : targets) {
				ClassNode tc = mcClass(t);
				// The dev benchmark's mixins also reach into Swoop's own classes.
				Path own = classes.resolve(t + ".class");
				if (tc == null && Files.exists(own)) tc = read(Files.readAllBytes(own));
				if (tc == null) {
					report(cn, "target class missing: " + t);
					continue;
				}
				checkMixin(cn, tc);
			}
		}
		if (!deferred.isEmpty()) checkOtherVersions();
		System.out.println(problems == 0 ? "mixin check: OK" : "mixin check: " + problems + " problem(s)");
		System.exit(problems == 0 ? 0 : 1);
	}

	static void report(ClassNode cn, String msg) {
		String line = cn.name.substring(cn.name.lastIndexOf('/') + 1) + ": " + msg;
		if (quiet != null) {
			quiet.add(line);
			return;
		}
		problems++;
		System.out.println(line);
	}

	static ClassNode read(byte[] b) {
		ClassNode cn = new ClassNode();
		new ClassReader(b).accept(cn, 0);
		return cn;
	}

	static ClassNode mcClass(String name) {
		name = name.replace('.', '/');
		if (mc.containsKey(name)) return mc.get(name);
		ClassNode cn = null;
		try {
			ZipEntry e = mcJar.getEntry((remap != null ? remap.obfClass(name) : name) + ".class");
			if (e != null) {
				try (InputStream in = mcJar.getInputStream(e)) {
					cn = remap != null ? remap.read(in.readAllBytes()) : read(in.readAllBytes());
				}
			} else {
				// JDK classes
				try (InputStream in = ClassLoader.getSystemResourceAsStream(name + ".class")) {
					if (in != null) cn = read(in.readAllBytes());
				}
			}
		} catch (IOException ex) {
			throw new UncheckedIOException(ex);
		}
		mc.put(name, cn);
		return cn;
	}

	static List<AnnotationNode> anns(List<AnnotationNode> a, List<AnnotationNode> b) {
		List<AnnotationNode> out = new ArrayList<>();
		if (a != null) out.addAll(a);
		if (b != null) out.addAll(b);
		return out;
	}

	static Object val(AnnotationNode a, String key) {
		if (a.values == null) return null;
		for (int i = 0; i < a.values.size(); i += 2) {
			if (a.values.get(i).equals(key)) return a.values.get(i + 1);
		}
		return null;
	}

	@SuppressWarnings("unchecked")
	static List<String> strings(Object o) {
		if (o == null) return List.of();
		if (o instanceof String s) return List.of(s);
		if (o instanceof List<?> l) {
			List<String> out = new ArrayList<>();
			for (Object x : l) {
				if (x instanceof String s) out.add(s);
				else if (x instanceof Type t) out.add(t.getInternalName());
			}
			return out;
		}
		if (o instanceof Type t) return List.of(t.getInternalName());
		return List.of();
	}

	static List<String> mixinTargets(ClassNode cn) {
		for (AnnotationNode a : anns(cn.visibleAnnotations, cn.invisibleAnnotations)) {
			if (a.desc.equals("Lorg/spongepowered/asm/mixin/Mixin;")) {
				List<String> out = new ArrayList<>();
				out.addAll(strings(val(a, "value")));
				for (String t : strings(val(a, "targets"))) out.add(t.replace('.', '/'));
				return out;
			}
		}
		return null;
	}

	static List<MethodNode> allMethods(ClassNode c) {
		List<MethodNode> out = new ArrayList<>();
		Set<String> seen = new HashSet<>();
		Deque<ClassNode> q = new ArrayDeque<>();
		q.add(c);
		while (!q.isEmpty()) {
			ClassNode x = q.poll();
			if (x == null || !seen.add(x.name)) continue;
			out.addAll(x.methods);
			if (x.superName != null) q.add(mcClass(x.superName));
			for (String i : x.interfaces) q.add(mcClass(i));
		}
		return out;
	}

	static FieldNode findField(ClassNode c, String name, String desc) {
		Set<String> seen = new HashSet<>();
		while (c != null && seen.add(c.name)) {
			for (FieldNode f : c.fields) if (f.name.equals(name) && (desc == null || f.desc.equals(desc))) return f;
			for (String i : c.interfaces) {
				ClassNode ic = mcClass(i);
				if (ic != null) for (FieldNode f : ic.fields) if (f.name.equals(name)) return f;
			}
			c = c.superName == null ? null : mcClass(c.superName);
		}
		return null;
	}

	/** Target methods in the class matching a mixin method selector. */
	static List<MethodNode> select(ClassNode tc, String sel) {
		String s = sel;
		if (s.startsWith("L") && s.contains(";")) s = s.substring(s.indexOf(';') + 1);
		String name = s;
		String desc = null;
		int p = s.indexOf('(');
		if (p >= 0) {
			name = s.substring(0, p);
			desc = s.substring(p);
		}
		List<MethodNode> out = new ArrayList<>();
		for (MethodNode m : tc.methods) {
			if ((name.equals("*") || m.name.equals(name)) && (desc == null || m.desc.equals(desc))) out.add(m);
		}
		return out;
	}

	static void checkMixin(ClassNode cn, ClassNode tc) {
		for (FieldNode f : cn.fields) {
			for (AnnotationNode a : anns(f.visibleAnnotations, f.invisibleAnnotations)) {
				if (a.desc.endsWith("/Shadow;")) {
					String name = f.name;
					if (findField(tc, name, f.desc) == null) {
						report(cn, "@Shadow field " + name + " " + f.desc + " not in " + tc.name + (findField(tc, name, null) != null ? " (other type)" : ""));
					}
				}
			}
		}
		for (MethodNode m : cn.methods) {
			for (AnnotationNode a : anns(m.visibleAnnotations, m.invisibleAnnotations)) {
				String kind = a.desc.substring(a.desc.lastIndexOf('/') + 1, a.desc.length() - 1);
				switch (kind) {
					case "Shadow" -> {
						boolean ok = allMethods(tc).stream().anyMatch(x -> x.name.equals(m.name) && x.desc.equals(m.desc));
						if (!ok) report(cn, "@Shadow method " + m.name + m.desc + " not in " + tc.name);
					}
					case "Accessor" -> {
						String n = strings(val(a, "value")).stream().findFirst().orElse(null);
						if (n == null) {
							n = m.name.replaceFirst("^(get|set|is)", "");
							n = Character.toLowerCase(n.charAt(0)) + n.substring(1);
						}
						if (findField(tc, n, null) == null) report(cn, "@Accessor field " + n + " not in " + tc.name);
					}
					case "Invoker" -> {
						String n = strings(val(a, "value")).stream().findFirst().orElse(null);
						if (n == null) {
							n = m.name.replaceFirst("^(call|invoke)", "");
							n = Character.toLowerCase(n.charAt(0)) + n.substring(1);
						}
						String nn = n;
						boolean ok = allMethods(tc).stream().anyMatch(x -> x.name.equals(nn) && x.desc.equals(m.desc));
						if (!ok) report(cn, "@Invoker " + n + m.desc + " not in " + tc.name);
					}
					case "Inject", "Redirect", "ModifyArg", "ModifyArgs", "ModifyVariable", "ModifyConstant", "ModifyExpressionValue", "WrapOperation", "WrapWithCondition", "ModifyReturnValue" ->
						checkHandler(cn, tc, m, a, kind);
					default -> {
					}
				}
			}
		}
	}

	static void checkHandler(ClassNode cn, ClassNode tc, MethodNode handler, AnnotationNode a, String kind) {
		Integer require = (Integer) val(a, "require");
		boolean optional = require != null && require == 0;
		if (optional && quiet == null) {
			// It may be written for another version this jar runs on (see the class comment).
			List<String> found = new ArrayList<>();
			quiet = found;
			try {
				checkHandlerOn(cn, tc, handler, a, kind, true);
			} finally {
				quiet = null;
			}
			if (!found.isEmpty()) deferred.add(new Deferred(cn, handler, kind, found));
			return;
		}
		checkHandlerOn(cn, tc, handler, a, kind, optional);
	}

	static void checkHandlerOn(ClassNode cn, ClassNode tc, MethodNode handler, AnnotationNode a, String kind, boolean optional) {
		List<String> sels = strings(val(a, "method"));
		List<AnnotationNode> ats = new ArrayList<>();
		Object at = val(a, "at");
		if (at instanceof AnnotationNode an) ats.add(an);
		else if (at instanceof List<?> l) for (Object o : l) if (o instanceof AnnotationNode an) ats.add(an);
		for (String sel : sels) {
			List<MethodNode> found = select(tc, sel);
			if (found.isEmpty()) {
				report(cn, kind + " " + handler.name + ": method \"" + sel + "\" not in " + tc.name + (optional ? " (require=0)" : ""));
				continue;
			}
			if (found.size() > 1 && !sel.contains("(") && !sel.equals("*")) {
				// Mixin applies to all overloads; just note it.
			}
			for (MethodNode tm : found) {
				if (kind.equals("Inject")) {
					Type[] want = Type.getArgumentTypes(tm.desc);
					Type[] have = Type.getArgumentTypes(handler.desc);
					boolean ok = have.length >= 1;
					if (have.length - 1 >= want.length) {
						for (int i = 0; i < want.length; i++) if (!want[i].equals(have[i])) ok = false;
						if (!have[want.length].getInternalName().startsWith("org/spongepowered/asm/mixin/injection/callback/CallbackInfo")) ok = false;
					} else if (have.length == 1) {
						ok = true; // only the CallbackInfo
					} else {
						ok = false;
					}
					if (!ok) report(cn, "Inject " + handler.name + handler.desc + " doesn't match " + tm.name + tm.desc);
				}
				for (AnnotationNode an : ats) checkAt(cn, tc, handler, tm, an, kind, optional);
			}
		}
	}

	static void checkAt(ClassNode cn, ClassNode tc, MethodNode handler, MethodNode tm, AnnotationNode at, String kind, boolean optional) {
		String value = (String) val(at, "value");
		String target = (String) val(at, "target");
		Integer ordinal = (Integer) val(at, "ordinal");
		if (value == null || target == null) return;
		if (!value.equals("INVOKE") && !value.equals("INVOKE_ASSIGN") && !value.equals("FIELD") && !value.equals("NEW")) return;
		int count = 0;
		if (value.equals("NEW")) {
			String type = target.startsWith("L") ? target.substring(1, target.length() - 1) : target;
			for (AbstractInsnNode in : tm.instructions) if (in instanceof TypeInsnNode t && t.getOpcode() == Opcodes.NEW && t.desc.equals(type)) count++;
		} else if (value.startsWith("INVOKE")) {
			// Lowner;name(desc)ret
			int semi = target.indexOf(';');
			String owner = target.substring(1, semi);
			String rest = target.substring(semi + 1);
			int p = rest.indexOf('(');
			String name = rest.substring(0, p);
			String desc = rest.substring(p);
			for (AbstractInsnNode in : tm.instructions) {
				if (in instanceof MethodInsnNode mi && mi.name.equals(name) && mi.desc.equals(desc) && (mi.owner.equals(owner) || isSub(mi.owner, owner))) count++;
			}
			if (count == 0) {
				ClassNode oc = mcClass(owner);
				boolean exists = oc != null && allMethods(oc).stream().anyMatch(x -> x.name.equals(name) && x.desc.equals(desc));
				report(cn, kind + " " + handler.name + ": " + tm.name + " never calls " + target + (oc == null ? " (owner class missing)" : exists ? "" : " (no such method)") + (optional ? " (require=0)" : ""));
				return;
			}
		} else {
			int semi = target.indexOf(';');
			String owner = target.substring(1, semi);
			String rest = target.substring(semi + 1);
			int c = rest.indexOf(':');
			String name = c >= 0 ? rest.substring(0, c) : rest;
			String desc = c >= 0 ? rest.substring(c + 1) : null;
			for (AbstractInsnNode in : tm.instructions) {
				if (in instanceof FieldInsnNode fi && fi.owner.equals(owner) && fi.name.equals(name) && (desc == null || fi.desc.equals(desc))) count++;
			}
		}
		if (count == 0) {
			report(cn, kind + " " + handler.name + ": no " + value + " " + target + " in " + tm.name + (optional ? " (require=0)" : ""));
		} else if (ordinal != null && ordinal >= count) {
			report(cn, kind + " " + handler.name + ": ordinal " + ordinal + " but only " + count + " of " + target + " in " + tm.name);
		}
	}

	static boolean isSub(String cls, String sup) {
		ClassNode c = mcClass(cls);
		Set<String> seen = new HashSet<>();
		Deque<ClassNode> q = new ArrayDeque<>();
		q.add(c);
		while (!q.isEmpty()) {
			ClassNode x = q.poll();
			if (x == null || !seen.add(x.name)) continue;
			if (x.name.equals(sup)) return true;
			if (x.superName != null) q.add(mcClass(x.superName));
			for (String i : x.interfaces) q.add(mcClass(i));
		}
		return false;
	}

	// ------------------------------------------------------------ other versions in the jar's range

	/** Every require = 0 hook that missed the node's game must apply on another version in its range. */
	static void checkOtherVersions() throws Exception {
		String game = opts.get("game"), range = opts.get("range"), manifest = opts.get("manifest");
		Map<String, String> others = new LinkedHashMap<>(); // version -> its version JSON
		if (game != null && range != null && manifest != null) {
			java.util.regex.Matcher m = java.util.regex.Pattern
					.compile("\"id\"\\s*:\\s*\"([^\"]+)\"\\s*,\\s*\"type\"\\s*:\\s*\"release\"\\s*,\\s*\"url\"\\s*:\\s*\"([^\"]+)\"")
					.matcher(Files.readString(Paths.get(manifest)));
			List<String> ids = new ArrayList<>();
			Map<String, String> urls = new HashMap<>();
			while (m.find()) {
				if (!m.group(1).equals(game) && inRange(m.group(1), range)) {
					ids.add(m.group(1));
					urls.put(m.group(1), m.group(2));
				}
			}
			ids.sort(MixinCheck::compare);
			for (String v : ids) others.put(v, urls.get(v));
		}
		Map<Deferred, List<String>> appliesOn = new LinkedHashMap<>();
		for (Deferred d : deferred) appliesOn.put(d, new ArrayList<>());
		ZipFile own = mcJar;
		Map<String, ClassNode> ownClasses = mc;
		Map<String, ClassNode> remapped = new HashMap<>();
		for (Map.Entry<String, String> v : others.entrySet()) {
			Path dir = Paths.get(opts.get("cache"), v.getKey());
			Path client = fetch(v.getValue(), dir);
			Intermediary inter = Intermediary.load(v.getKey(), dir);
			mcJar = new ZipFile(client.toFile());
			mc = new HashMap<>();
			remap = inter;
			try {
				for (Deferred d : deferred) {
					// An obfuscated game: check the remapped jar's copy of the mixin.
					ClassNode cn = d.cn;
					if (inter != null) {
						cn = remapped.get(d.cn.name);
						if (cn == null) {
							try (ZipFile jar = new ZipFile(opts.get("remapped"))) {
								try (InputStream in = jar.getInputStream(jar.getEntry(d.cn.name + ".class"))) {
									cn = read(in.readAllBytes());
								}
							}
							remapped.put(d.cn.name, cn);
						}
					}
					List<String> found = new ArrayList<>();
					boolean seen = false;
					quiet = found;
					try {
						for (MethodNode h : cn.methods) {
							if (!h.name.equals(d.handler.name)) continue;
							for (AnnotationNode a : anns(h.visibleAnnotations, h.invisibleAnnotations)) {
								if (!a.desc.endsWith("/" + d.kind + ";")) continue;
								seen = true;
								for (String t : mixinTargets(cn)) {
									ClassNode tc = mcClass(t);
									if (tc == null) found.add("target class missing: " + t);
									else checkHandlerOn(cn, tc, h, a, d.kind, true);
								}
							}
						}
					} finally {
						quiet = null;
					}
					if (seen && found.isEmpty()) appliesOn.get(d).add(v.getKey());
				}
			} finally {
				mcJar.close();
				remap = null;
			}
		}
		mcJar = own;
		mc = ownClasses;
		for (Map.Entry<Deferred, List<String>> e : appliesOn.entrySet()) {
			Deferred d = e.getKey();
			if (!e.getValue().isEmpty()) {
				System.out.println(d.cn.name.substring(d.cn.name.lastIndexOf('/') + 1) + ": " + d.kind + " " + d.handler.name
						+ " (require=0) is for " + String.join(", ", e.getValue()) + ", not " + game);
				continue;
			}
			for (String p : d.problems) {
				problems++;
				System.out.println(p + (others.isEmpty() ? "" : "; applies on none of " + String.join(", ", others.keySet()) + " either"));
			}
		}
	}

	/** A Fabric version range as fabric.mod.json writes it: "1.13.2", or ">=1.16 <1.17". */
	static boolean inRange(String v, String range) {
		if (!v.matches("[0-9]+(\\.[0-9]+)*")) return false;
		for (String c : range.trim().split("\\s+")) {
			String op = c.replaceAll("[0-9].*$", "");
			int d = compare(v, c.substring(op.length()));
			boolean ok = switch (op) {
				case ">=" -> d >= 0;
				case ">" -> d > 0;
				case "<=" -> d <= 0;
				case "<" -> d < 0;
				case "", "=" -> d == 0;
				default -> throw new IllegalArgumentException("version range: " + range);
			};
			if (!ok) return false;
		}
		return true;
	}

	static int compare(String a, String b) {
		String[] x = a.split("\\."), y = b.split("\\.");
		for (int i = 0; i < Math.max(x.length, y.length); i++) {
			int d = (i < x.length ? Integer.parseInt(x[i]) : 0) - (i < y.length ? Integer.parseInt(y[i]) : 0);
			if (d != 0) return d;
		}
		return 0;
	}

	static final java.net.http.HttpClient HTTP = java.net.http.HttpClient.newBuilder()
			.followRedirects(java.net.http.HttpClient.Redirect.NORMAL).build();

	/** The version's client jar, downloaded once into dir. */
	static Path fetch(String versionJson, Path dir) throws Exception {
		Path jar = dir.resolve("client.jar");
		if (Files.isRegularFile(jar)) return jar;
		Files.createDirectories(dir);
		var r = HTTP.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(versionJson)).build(),
				java.net.http.HttpResponse.BodyHandlers.ofString());
		if (r.statusCode() != 200) throw new IOException(versionJson + ": HTTP " + r.statusCode());
		java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"client\"\\s*:\\s*\\{[^}]*\"url\"\\s*:\\s*\"([^\"]+)\"").matcher(r.body());
		if (!m.find()) throw new IOException("no client download in " + versionJson);
		if (!download(m.group(1), jar)) throw new IOException(m.group(1) + ": not found");
		return jar;
	}

	/** False when the server has no such file. */
	static boolean download(String url, Path to) throws Exception {
		Path part = to.resolveSibling(to.getFileName() + ".part");
		var r = HTTP.send(java.net.http.HttpRequest.newBuilder(java.net.URI.create(url)).build(),
				java.net.http.HttpResponse.BodyHandlers.ofFile(part));
		if (r.statusCode() == 404) {
			Files.deleteIfExists(part);
			return false;
		}
		if (r.statusCode() != 200) throw new IOException(url + ": HTTP " + r.statusCode());
		Files.move(part, to, StandardCopyOption.REPLACE_EXISTING);
		return true;
	}

	/** Fabric's intermediary names for one version (official to intermediary), from its v2 tiny file. */
	static final class Intermediary extends Remapper {
		final Map<String, String> classes = new HashMap<>(), back = new HashMap<>(), members = new HashMap<>();
		/** Obfuscated class to its super types, for members reached through a subclass. */
		final Map<String, List<String>> supers = new HashMap<>();

		Intermediary() {
			super(Opcodes.ASM9);
		}

		/** Null when Fabric has no intermediary for the version (26.1 and later aren't obfuscated). */
		static Intermediary load(String version, Path dir) throws Exception {
			Path tiny = dir.resolve("intermediary.tiny");
			if (!Files.isRegularFile(tiny)) {
				Path none = dir.resolve("no-intermediary");
				if (Files.exists(none)) return null;
				Path jar = dir.resolve("intermediary-v2.jar");
				if (!download("https://maven.fabricmc.net/net/fabricmc/intermediary/" + version + "/intermediary-" + version + "-v2.jar", jar)) {
					Files.createFile(none);
					return null;
				}
				try (ZipFile z = new ZipFile(jar.toFile()); InputStream in = z.getInputStream(z.getEntry("mappings/mappings.tiny"))) {
					Files.write(tiny, in.readAllBytes());
				}
				Files.delete(jar);
			}
			Intermediary m = new Intermediary();
			List<String> lines = Files.readAllLines(tiny);
			List<String> head = Arrays.asList(lines.get(0).split("\t"));
			int from = head.indexOf("official") - 3, to = head.indexOf("intermediary") - 3;
			String owner = null;
			for (String l : lines.subList(1, lines.size())) {
				String[] p = l.split("\t", -1);
				if (p[0].equals("c")) {
					owner = p[1 + from];
					m.classes.put(owner, p[1 + to]);
					m.back.put(p[1 + to], owner);
				} else if (p.length > 4 && p[0].isEmpty() && (p[1].equals("m") || p[1].equals("f"))) {
					// "\tm\t<desc, official>\t<names...>"
					m.members.put(owner + "." + p[3 + from] + (p[1].equals("m") ? p[2] : ""), p[3 + to]);
				}
			}
			return m;
		}

		String obfClass(String name) {
			return back.getOrDefault(name, name);
		}

		@Override
		public String map(String internalName) {
			return classes.get(internalName);
		}

		@Override
		public String mapMethodName(String owner, String name, String descriptor) {
			String n = member(owner, name + descriptor);
			return n != null ? n : name;
		}

		@Override
		public String mapFieldName(String owner, String name, String descriptor) {
			String n = member(owner, name);
			return n != null ? n : name;
		}

		/** A member's intermediary name, looked up on the owner and then on its super types. */
		String member(String owner, String key) {
			Deque<String> q = new ArrayDeque<>(List.of(owner));
			Set<String> seen = new HashSet<>();
			while (!q.isEmpty()) {
				String c = q.poll();
				if (!seen.add(c)) continue;
				String n = members.get(c + "." + key);
				if (n != null) return n;
				q.addAll(superTypes(c));
			}
			return null;
		}

		List<String> superTypes(String obf) {
			List<String> s = supers.get(obf);
			if (s != null) return s;
			s = new ArrayList<>();
			try {
				ZipEntry e = mcJar.getEntry(obf + ".class");
				if (e != null) {
					try (InputStream in = mcJar.getInputStream(e)) {
						ClassReader r = new ClassReader(in.readAllBytes());
						if (r.getSuperName() != null) s.add(r.getSuperName());
						s.addAll(Arrays.asList(r.getInterfaces()));
					}
				}
			} catch (IOException ex) {
				throw new UncheckedIOException(ex);
			}
			supers.put(obf, s);
			return s;
		}

		ClassNode read(byte[] b) {
			ClassNode cn = new ClassNode();
			new ClassReader(b).accept(new ClassRemapper(cn, this), 0);
			return cn;
		}
	}
}
