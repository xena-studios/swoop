// Shared by every node's build script (build.<loader>.gradle.kts), applied after the loader
// plugin. The node script sets, before applying this:
//   extra["swoop.mc"]      Minecraft version of the node (e.g. "26.4.1")
//   extra["swoop.loader"]  "fabric", "neoforge" or "forge"
//   extra["swoop.modJar"]  Provider<RegularFile>: the loader's finished jar (remapped/reobfuscated)
// and this script adds the shared sources, resources, the two-mod split and the checks.
import java.util.zip.ZipFile

val mc = extra["swoop.mc"] as String
val loader = extra["swoop.loader"] as String
@Suppress("UNCHECKED_CAST")
val modJarFile = extra["swoop.modJar"] as Provider<RegularFile>
val javaVersion = property("deps.java").toString().toInt()
val swoopRelease = project.hasProperty("swoop.release")

version = "${property("mod.version")}+$mc"
group = property("mod.group").toString()

val sourceSets = the<SourceSetContainer>()
// Shared, Minecraft-free logic (modules, settings, HUD styles, menus, server API, waypoints),
// and this loader's thin layer (entrypoints, platform hooks).
val commonSrc = rootProject.file("../swoop-common/src/main/java")
// Given relative to the node (versions/<node>/src/...), Stonecutter maps it to the root's src/loader
// and runs its version comments there too (`//? if >=1.21 {` in the NeoForge layer).
val loaderSrc = project.file("src/loader/$loader/java")
sourceSets.named("main") {
    java.srcDir(commonSrc)
    java.srcDir(loaderSrc)
}
// Forge's entrypoints change with each Forge era, so they live in src/main (where Stonecutter's
// version comments work) under .../loader/forge, and only Forge nodes compile them.
if (loader != "forge") {
    sourceSets.named("main") {
        java.exclude("com/swoopclient/mc/core/loader/forge/**", "com/swoopclient/mc/loader/forge/**", "com/swoopclient/mc/dev/forge/**")
    }
}
// Mod Menu's API before 1.16 is the older io.github.prospector one: those Fabric nodes build
// LegacyModMenuEntry (src/loader/fabric-legacy) instead of ModMenuEntry.
val legacyModMenu = loader == "fabric" && !mcAtLeast("1.16")
if (loader == "fabric" && !project.hasProperty("deps.modmenu")) {
    // No Mod Menu for this version (1.13.2): no entry class (the entrypoint is never asked for).
    sourceSets.named("main") { java.exclude("com/swoopclient/mc/core/loader/ModMenuEntry.java") }
} else if (legacyModMenu) {
    sourceSets.named("main") {
        java.srcDir(rootProject.file("src/loader/fabric-legacy/java"))
        java.exclude("com/swoopclient/mc/core/loader/ModMenuEntry.java")
    }
}
// The performance modules (mc/perf, docs/perf.md): in Swoop Core on the versions no other renderer or
// culling mod covers: 1.14.x and 1.15.2 on Fabric (Sodium starts at 1.16.3) and Forge (nothing there
// before Rubidium on 1.16.5), and the Forge versions with no Rubidium or Embeddium build: 1.17.1 and
// 1.20.3 to 26.4.1 (docs/perf.md, "Forge 1.17.1 and 1.20.3 to 26.4.1"); 1.13.2 gets none (docs/perf.md:
// nothing to gain there). Their sources are in src/perf (version comments work there, as in
// src/loader). Other nodes leave all of it out: SwoopCore starts them by name, if they're there.
val perfNode = (mcAtLeast("1.14") && !mcAtLeast("1.16") && (loader == "fabric" || loader == "forge")) ||
    (loader == "forge" && ((mcAtLeast("1.17") && !mcAtLeast("1.18")) || mcAtLeast("1.20.3")))
if (perfNode) {
    sourceSets.named("main") {
        java.srcDir(project.file("src/perf/java"))
        resources.srcDir(rootProject.file("src/perf/resources"))
        // The dev walks and benchmark per era: PerfShots (1.14, 1.15: its own world, Mod Menu or
        // Forge 28-31's mod list), PerfWalk and ServerBench (Forge 1.17+: the benchmark joins a server).
        if (mcAtLeast("1.17")) java.exclude("com/swoopclient/mc/perf/dev/PerfShots.java")
        else java.exclude("com/swoopclient/mc/perf/dev/PerfWalk.java", "com/swoopclient/mc/perf/dev/ServerBench.java")
        // perf.chunks' hooks: their target classes are gone from 1.18 (see perfMixins below).
        if (mcAtLeast("1.18")) java.exclude("com/swoopclient/mc/perf/mixin/LevelRendererChunksMixin.java", "com/swoopclient/mc/perf/mixin/RenderChunkNeighboursMixin.java")
        // The renderer invoker's target method exists from 1.21.2 (the Mixin annotation processor checks it).
        if (!mcAtLeast("1.21.2")) java.exclude("com/swoopclient/mc/perf/mixin/EntityRendererInvoker.java")
        // perf.chunks' neighbour cache: 1.17's visibility search only.
        if (!(mcAtLeast("1.17") && !mcAtLeast("1.18"))) java.exclude("com/swoopclient/mc/perf/mixin/LevelRendererNeighboursMixin.java", "com/swoopclient/mc/perf/mixin/ViewAreaInvoker.java")
    }
}
if (loader != "fabric") {
    // The mixin config plugins (OptionalMixins, and the performance modules' own) name ASM's
    // ClassNode. The loaders run ASM, but not all of them bring it to the compile classpath.
    repositories { mavenCentral() }
    dependencies { "compileOnly"("org.ow2.asm:asm-tree:7.2") }
}
// The dev-only benchmark mod (docs/bench-modern.md): its own tiny jar, swoop-bench, built only by
// dev builds of the 26.4.1 Fabric node and never shipped. It uses no Swoop classes, so the same jar
// measures the Swoop pack and other modpacks (Fabulously Optimized) alike. The 1.14.4 and 1.15.2
// Fabric nodes build their own (src/benchLegacy, same JSON) to measure the performance modules.
val benchNode = !swoopRelease && loader == "fabric" && (mc == "26.4.1" || mc == "1.15.2" || mc == "1.14.4")
val benchOnly = listOf("com/swoopclient/bench/**", "swoop_bench.mixins.json")
if (benchNode) {
    val legacyBench = mc != "26.4.1"
    sourceSets.named("main") {
        java.srcDir(if (legacyBench) project.file("src/benchLegacy/java") else rootProject.file("src/bench/java"))
        resources.srcDir(rootProject.file(if (legacyBench) "src/benchLegacy/resources" else "src/bench/resources"))
    }
}

configure<JavaPluginExtension> {
    // Java 8 and 16 nodes (1.14–1.17) compile on JDK 17 with --release (CI has no JDK 8 or 16).
    toolchain { languageVersion = JavaLanguageVersion.of(maxOf(javaVersion, 17)) }
}
tasks.withType<JavaCompile>().configureEach {
    options.release = javaVersion
    options.encoding = "UTF-8"
}

// Swoop cosmetics (cape and wings, docs/cosmetics.md): on every node (each was checked in game with
// the `cosmetics` walk). A node left out here doesn't register the module (BuildFlags.COSMETICS) and
// keeps the wings' hooks out of its mixin list.
val cosmeticsNodesLeftOut = setOf<String>()
val cosmetics = "$mc-$loader" !in cosmeticsNodesLeftOut

// Mixins per mod and loader. NeoForge and Forge register the channels and draw the HUD through
// their own events (src/loader), so they need fewer mixins than plain Fabric.
val coreMixins = when (loader) {
    "fabric" -> listOf("DisconnectMixin", "MinecraftMixin", "OptionsKeysMixin", "OptionsMixin", "PayloadCodecMixin", "PayloadEncodeMixin", "ServerApiMixin", "KeyboardMixin")
    else -> listOf("DisconnectMixin", "MinecraftMixin", "OptionsMixin", "ServerApiMixin", "KeyboardMixin")
} + "ToastSlotMixin" +
    // The join fix for the auto-read race in Connection.sendPacket. Forge 1.14 to 1.19.4 has the same
    // fix in its own patch (the switch is queued on the event loop), so there's nothing to hook there.
    (if (loader == "forge" && mcAtLeast("1.14") && !mcAtLeast("1.20")) emptyList() else listOf("ConnectionAutoReadMixin")) +
    // Forge from 1.20.5 decodes payloads on channels it doesn't know with vanilla's codec, as on
    // Fabric: Swoop keeps its own the same way (1.20.2-1.20.4: Forge event channels instead).
    (if (loader == "forge" && mcAtLeast("1.20.5")) listOf("PayloadCodecMixin", "PayloadEncodeMixin") else emptyList())
// Core's hooks that only change how things look, in a config of their own that isn't required: one
// that doesn't fit next to another mod is left out instead of stopping the game (OptionalMixins).
val cosmeticsMixins =
    // A click on a friend's toast with a screen open (docs/core-social.md, hook 6).
    listOf("ToastClickMixin") +
    // The Wardrobe's offline skin and the Swoop cape (one hook on the player's skin).
    listOf("LocalSkinMixin") +
    // Swoop wings: a player render layer, on the nodes that draw cosmetics.
    // And emotes: a player's arms, legs and head after the game has posed them.
    (if (cosmetics) listOf("CosmeticsLayerMixin", "LivingEntityRendererInvoker", "EmotePoseMixin") else emptyList()) +
    // The Swoop badge in the tab list and on name tags (docs/core-social.md, hook 4).
    listOf("TabBadgeMixin", "NameTagMarkMixin", "NameTagDrawMixin")
// The same for the full mod's 3D skins.
val skinsMixins = listOf("PlayerModelMixin", "Skins3DMixin", "SkinManagerAccessor", "SkullSkinMixin", "SkullModelMixin")
// Menus (title, pause, loading overlay) are restyled in place on every loader.
val menuMixins = listOf("AbstractButtonMixin", "AbstractSliderButtonMixin", "SliderAccessor", "LoadingOverlayMixin", "LogoRendererMixin", "PanoramaMixin",
    "PauseScreenMixin", "ScreenInvoker", "ScreenMixin", "SplashRendererMixin", "TitleScreenMixin", "WidgetAccessor", "WindowMixin") +
    // Tweaks (mc.tweaks): zoom, crosshair, hit colour, low fire, particles, water and fog, fullbright, hitboxes, held item.
    listOf("OptionInstanceAccessor", "OverlayTextureMixin", "TweaksAttackMixin", "TweaksCrosshairMixin", "TweaksFogMixin",
        "TweaksFovMixin", "GameRendererInvoker", "BetterF3Mixin", "DebugEntriesMixin", "DebugCollectorAccessor", "LateDepthClearMixin", "MobsOutOfViewMixin", "FrustumAccessor",
        "HitColourGlMixin", "KeyHoldMixin", "TweaksHandMixin", "TweaksHitboxMixin", "TweaksHitboxEyesMixin", "ServerTimeMixin", "TweaksLightMixin", "TweaksParticlesMixin", "TweaksScreenEffectMixin")
val fullMixins = when (loader) {
    "fabric" -> listOf("HudMixin", "MouseHandlerMixin", "WindowTitleMixin")
    else -> listOf("MouseHandlerMixin", "WindowTitleMixin")
} + menuMixins + "HudEffectsMixin" +
    // From 1.20.6 Forge draws the HUD through vanilla's Gui again (before, its own Gui and events).
    (if (loader == "forge" && mcAtLeast("1.20.6")) listOf("HudMixin") else emptyList())
// Mixins whose target class only exists from (or before) some Minecraft version: nodes outside
// that range leave them out of the mixin list (the class still compiles there, unused).
fun mcAtLeast(v: String): Boolean {
    val a = mc.split('.').map { it.toInt() }
    val b = v.split('.').map { it.toInt() }
    for (i in 0 until maxOf(a.size, b.size)) {
        val d = a.getOrElse(i) { 0 } - b.getOrElse(i) { 0 }
        if (d != 0) return d > 0
    }
    return true
}
val mixinSince = mapOf("LateDepthClearMixin" to "26.4", "MobsOutOfViewMixin" to "26.4", "TweaksHitboxEyesMixin" to "1.21.5", "FrustumAccessor" to "26.4", "DebugEntriesMixin" to "26.4", "DebugCollectorAccessor" to "26.4", "SplashRendererMixin" to "1.20", "LoadingOverlayMixin" to "1.14", "LogoRendererMixin" to "1.19.4", "AbstractSliderButtonMixin" to "1.19.4", "OptionInstanceAccessor" to "1.19",
    // 1.14 and before tint hurt mobs with GL state (HitColourGlMixin instead) and set the window title once.
    "OverlayTextureMixin" to "1.15", "WindowTitleMixin" to "1.15")
// Before 1.15 only: the hurt tint's GL colour, the keys Toggle Sprint holds (no vanilla toggles
// there) and the Screen invoker (1.13/1.14 name its methods differently).
val mixinBefore = mapOf("TweaksHitboxEyesMixin" to "1.21.11", "HitColourGlMixin" to "1.15", "KeyHoldMixin" to "1.15", "ScreenInvoker" to "1.15",
    // 1.20.2 rewrote Connection.sendPacket.
    "ConnectionAutoReadMixin" to "1.20.2")
fun forThisVersion(mixins: List<String>) =
    mixins.filter { m -> mixinSince[m]?.let { mcAtLeast(it) } ?: true }.filter { m -> mixinBefore[m]?.let { !mcAtLeast(it) } ?: true }
        .let { if (bootsOwnMixin) it.sortedBy { m -> if (m in preparedFirst) 0 else 1 } else it }
// Forge before 1.15 ships no Mixin; Swoop Core boots one (docs/modern-status.md, "Mixin on Forge
// 1.14.4"). ModLauncher 4 there counts every class Mixin reads as loaded, so a mixin that extends
// Screen (PauseScreenMixin, TitleScreenMixin) would make ScreenMixin's target "loaded too early":
// mixins on classes other mixins extend are prepared first.
val bootsOwnMixin = loader == "forge" && !mcAtLeast("1.15")
val preparedFirst = setOf("ScreenMixin")
// Forge 1.17-1.20.1 (ModDevGradle Legacy) runs on SRG names: mixins need the refmap the annotation processor writes.
// (The Loom-built Forge nodes remap their mixins to SRG directly, or need none, and set "swoop.refmap" to false.)
val refmap = if (loader == "forge" && extra.properties["swoop.refmap"] != false) "swoop.refmap.json" else null

// The performance modules' mixins per version: the chunk bookkeeping hooks exist only up to 1.17
// (getVisibleDirections only before 1.17; the neighbour cache is 1.17's), the renderer invoker
// only from 1.21.2.
val perfMixins = listOf("BlockEntityCullableMixin", "BlockEntityRenderDispatcherMixin", "EntityCullableMixin", "EntityRenderDispatcherMixin",
    "PerfMinecraftMixin") +
    (if (!mcAtLeast("1.17")) listOf("LevelRendererChunksMixin") else emptyList()) +
    (if (!mcAtLeast("1.18")) listOf("RenderChunkNeighboursMixin") else emptyList()) +
    (if (mcAtLeast("1.17") && !mcAtLeast("1.18")) listOf("LevelRendererNeighboursMixin", "ViewAreaInvoker") else emptyList()) +
    (if (mcAtLeast("1.21.2")) listOf("EntityRendererInvoker") else emptyList())

val metaProps = mapOf(
    "version" to project.version.toString(),
    "modVersion" to property("mod.version").toString(),
    "mc" to (findProperty("mod.mc_dep") ?: "").toString(),
    "mcRange" to (findProperty("mod.mc_range") ?: "").toString(),
    // Forge: the loader versions mods.toml accepts and the jar's pack format, per node.
    "forgeRange" to (findProperty("mod.forge_range") ?: "").toString(),
    "packFormat" to (findProperty("mod.pack_format") ?: "").toString(),
    "java" to javaVersion.toString(),
    // Mixin compatibility level; Forge's Mixin knows JAVA_17 on 1.20.6 and JAVA_21 up to 26.x (mod.mixin_java per node).
    "mixinJava" to (findProperty("mod.mixin_java") ?: javaVersion).toString(),
    "modmenuEntry" to "com.swoopclient.mc.core.loader." + (if (legacyModMenu) "LegacyModMenuEntry" else "ModMenuEntry"),
    "refmap" to (refmap?.let { "\n  \"refmap\": \"$it\"," } ?: ""),
    "coreMixins" to forThisVersion(coreMixins).joinToString(", ") { "\"$it\"" },
    "cosmeticsMixins" to forThisVersion(cosmeticsMixins).joinToString(", ") { "\"$it\"" },
    "skinsMixins" to forThisVersion(skinsMixins).joinToString(", ") { "\"$it\"" },
    "fullMixins" to forThisVersion(fullMixins).joinToString(", ") { "\"$it\"" },
    // Core's extra mixin config on the nodes with the performance modules (fabric.mod.json).
    "perfConfig" to (if (perfNode) ", \"swoop-perf.mixins.json\"" else ""),
    "perfMixins" to perfMixins.joinToString(", ") { "\"$it\"" },
)

// Swoop's modern UI pack, shipped in the jar at /swoop/packs/Swoop.zip (installed once, like 1.8.9).
val swoopPack = rootProject.file("../../packs/swoop/dist/Swoop-modern.zip")
// The module icons (one atlas + index, drawn by mods/swoop-1.8.9/tools/module_icons.py), shared with 1.8.9.
val moduleIcons = rootProject.file("../swoop-1.8.9/src/main/resources/assets/swoop/textures/gui")

tasks.named<ProcessResources>("processResources") {
    inputs.properties(metaProps)
    filesMatching("*.mixins.json") { expand(metaProps) }
    from(moduleIcons) {
        include("module_icons.png", "module_icons.txt")
        into("assets/swoop/textures/gui")
    }
    if (swoopPack.isFile) {
        from(swoopPack) {
            into("swoop/packs")
            rename { "Swoop.zip" }
        }
    }
}

// Release builds (-Pswoop.release): dev-only code in com.swoopclient.mc.dev and mc.core.dev is left out, and
// checkReleaseJar fails if any of it (or a dev env-var read) remains. Same rule as the 1.8.9
// mod; see docs/RELEASING.md, "Dev hooks".
val buildFlagsDir = layout.buildDirectory.dir("generated/sources/swoopBuildFlags")
val generateBuildFlags = tasks.register("generateBuildFlags") {
    inputs.property("release", swoopRelease)
    inputs.property("cosmetics", cosmetics)
    outputs.dir(buildFlagsDir)
    doLast {
        val file = buildFlagsDir.get().file("com/swoopclient/mc/core/BuildFlags.java").asFile
        file.parentFile.mkdirs()
        file.writeText(
            """
            package com.swoopclient.mc.core;

            /** Generated by mods/modern/swoop.gradle.kts. False in release builds (-Pswoop.release). */
            public final class BuildFlags {
            	public static final boolean DEV = ${!swoopRelease};
            	/** Swoop cosmetics are drawn on this node (its renderer hooks are in the mixin list). */
            	public static final boolean COSMETICS = $cosmetics;

            	private BuildFlags() {}
            }
            """.trimIndent() + "\n"
        )
    }
}
sourceSets.named("main") { java.srcDir(buildFlagsDir) }
tasks.named("compileJava") { dependsOn(generateBuildFlags) }
if (swoopRelease) {
    tasks.named<Jar>("jar") { exclude("com/swoopclient/mc/dev/**", "com/swoopclient/mc/core/dev/**", "com/swoopclient/mc/perf/dev/**") }
}

// Two mods from one build (docs/mod-modern.md, "Swoop Core and Swoop"): the loader's finished
// jar is split by path. Swoop Core gets everything except the full mod's files; Swoop gets only
// those. Each gets its own metadata from src/main/metadata/<loader>/{core,full}. No package is
// in both jars (NeoForge and Forge load mods as Java modules, which can't share packages).
val fullOnly = listOf(
    "com/swoopclient/mc/*.class",
    "com/swoopclient/mc/hud/**",
    "com/swoopclient/mc/menus/**",
    "com/swoopclient/mc/tweaks/**",
    "com/swoopclient/mc/waypoints/**",
    "com/swoopclient/mc/debug/**",
    "com/swoopclient/mc/skins/**",
    "com/swoopclient/mc/mixin/**",
    "com/swoopclient/mc/loader/**",
    "com/swoopclient/mc/dev/**",
    "swoop.mixins.json", "swoop_skins.mixins.json",
    "swoop/packs/**",
)
val loaderMetadata = listOf("fabric.mod.json", "META-INF/neoforge.mods.toml", "META-INF/mods.toml", "META-INF/MANIFEST.MF")

val neoForgeModsToml = loader == "neoforge" && !mcAtLeast("1.20.5")
fun metadataTask(part: String) = tasks.register<Copy>("${part}Metadata") {
    inputs.properties(metaProps)
    from(rootProject.file("src/main/metadata/$loader/$part"))
    into(layout.buildDirectory.dir("generated/metadata/$part"))
    expand(metaProps)
    // NeoForge 20.4 and older read META-INF/mods.toml (neoforge.mods.toml from 20.5).
    if (neoForgeModsToml) rename("neoforge.mods.toml", "mods.toml")
    // NeoForge 20.2 and 20.3 read "mandatory" where later ones read "type" (20.4 reads "mandatory"
    // only when "type" is missing): those jars carry both.
    if (neoForgeModsToml) filter { it.replace("type = \"required\"", "type = \"required\"\nmandatory = true") }
    // Those also want a pack.mcmeta in each mod jar, as Forge 1.20.1 does ("failed to load a
    // valid ResourcePackInfo" otherwise). Pack format 18 is 1.20.2, 22 is 1.20.3 and 1.20.4.
    if (neoForgeModsToml) {
        val packFormat = if (mcAtLeast("1.20.3")) 22 else 18
        val name = if (part == "core") "Swoop Core" else "Swoop"
        doLast {
            destinationDir.resolve("pack.mcmeta").writeText(
                "{\n  \"pack\": {\n    \"description\": \"$name\",\n    \"pack_format\": $packFormat\n  }\n}\n")
        }
    }
}
val coreMetadata = metadataTask("core")
val fullMetadata = metadataTask("full")

fun Jar.mixinManifest(config: String) {
    if (loader == "forge") {
        manifest.attributes("MixinConfigs" to config)
    }
}

val coreJar = tasks.register<Jar>("coreJar") {
    group = "build"
    dependsOn(coreMetadata)
    inputs.file(modJarFile)
    archiveBaseName = "swoop-core"
    archiveVersion = "${project.version}-$loader"
    destinationDirectory = layout.buildDirectory.dir("split")
    from(modJarFile.map { zipTree(it) }) {
        exclude(fullOnly); exclude(benchOnly); exclude(loaderMetadata)
        exclude("META-INF/LICENSE-swoop.txt") // every jar adds its own (below)
    }
    from(coreMetadata)
    mixinManifest("swoop_core.mixins.json,swoop_cosmetics.mixins.json" + (if (perfNode) ",swoop-perf.mixins.json" else ""))
}

val fullJar = tasks.register<Jar>("fullJar") {
    group = "build"
    dependsOn(fullMetadata)
    inputs.file(modJarFile)
    archiveBaseName = "swoop"
    archiveVersion = "${project.version}-$loader"
    destinationDirectory = layout.buildDirectory.dir("split")
    from(modJarFile.map { zipTree(it) }) {
        include(fullOnly)
        refmap?.let { include(it) }
    }
    from(rootProject.file("src/main/resources/assets/swoop/icon.png")) { rename { "swoop.png" } }
    from(fullMetadata)
    mixinManifest("swoop.mixins.json,swoop_skins.mixins.json")
}

if (benchNode) {
    val benchMetadata = metadataTask("bench")
    val benchJar = tasks.register<Jar>("benchJar") {
        group = "build"
        dependsOn(benchMetadata)
        inputs.file(modJarFile)
        archiveBaseName = "swoop-bench"
        archiveVersion = "${project.version}-$loader"
        destinationDirectory = layout.buildDirectory.dir("split")
        from(modJarFile.map { zipTree(it) }) { include(benchOnly) }
        from(benchMetadata)
    }
    /** The bench jar runs without Swoop (in FO-only instances): it must not use Swoop's classes. */
    val checkBench = tasks.register("checkBench") {
        val jar = benchJar.flatMap { it.archiveFile }
        inputs.file(jar)
        doLast {
            val problems = mutableListOf<String>()
            ZipFile(jar.get().asFile).use { zip ->
                for (e in zip.entries().toList()) {
                    if (!e.name.endsWith(".class")) continue
                    val text = String(zip.getInputStream(e).readBytes(), Charsets.ISO_8859_1)
                    Regex("com/swoopclient/(?!bench/)[A-Za-z/]+").find(text)?.let { problems += "${e.name} uses ${it.value}" }
                }
            }
            if (problems.isNotEmpty()) throw GradleException("swoop-bench must stand alone:\n  " + problems.joinToString("\n  "))
        }
    }
    tasks.register<Copy>("collectBenchJar") {
        dependsOn(checkBench)
        from(benchJar.flatMap { it.archiveFile }) { rename { "swoop-bench-$mc-$loader.jar" } }
        into(rootProject.layout.buildDirectory.dir("libs"))
    }
    tasks.named("build") { finalizedBy("collectBenchJar") }
}

/** Swoop Core must not use the full mod: it ships alone in modpacks. */
val checkSplit = tasks.register("checkSplit") {
    val core = coreJar.flatMap { it.archiveFile }
    val full = fullJar.flatMap { it.archiveFile }
    inputs.files(core, full)
    val metaName = when (loader) {
        "fabric" -> "fabric.mod.json"
        "neoforge" -> if (neoForgeModsToml) "META-INF/mods.toml" else "META-INF/neoforge.mods.toml"
        else -> "META-INF/mods.toml"
    }
    doLast {
        val fullRef = Regex("com/swoopclient/mc/(hud/|menus/|tweaks/|waypoints/|debug/|skins/|mixin/|loader/|dev/|SwoopMod|SwoopPack|BuiltinPack)")
        // The performance modules, which only some nodes have: the rest starts them by name.
        val perfPath = "com/swoopclient/mc/perf/"
        val problems = mutableListOf<String>()
        val packages = mutableMapOf<String, MutableSet<String>>()
        fun scan(name: String, jar: File, check: (ZipFile) -> Unit) = ZipFile(jar).use { zip ->
            for (e in zip.entries().toList()) {
                if (e.name.endsWith(".class")) packages.getOrPut(e.name.substringBeforeLast('/')) { mutableSetOf() } += name
            }
            check(zip)
        }
        scan("core", core.get().asFile) { zip ->
            for (e in zip.entries().toList()) {
                if (!e.name.endsWith(".class")) continue
                val text = String(zip.getInputStream(e).readBytes(), Charsets.ISO_8859_1)
                fullRef.find(text)?.let { problems += "${e.name} uses ${it.value} (full mod only)" }
                if (!e.name.startsWith(perfPath) && text.contains(perfPath)) problems += "${e.name} uses the performance modules (only some versions have them)"
            }
            val perf = zip.getEntry("${perfPath}Perf.class") != null && zip.getEntry("swoop-perf.mixins.json") != null
            if (perf != perfNode) problems += "Swoop Core ${if (perf) "has" else "lacks"} the performance modules"
            if (zip.getEntry(metaName)?.let { String(zip.getInputStream(it).readBytes()).contains("swoop_core") } != true) {
                problems += "Swoop Core has no $metaName for swoop_core"
            }
        }
        scan("full", full.get().asFile) { zip ->
            if (zip.getEntry("com/swoopclient/mc/SwoopMod.class") == null) problems += "Swoop has no SwoopMod"
            if (zip.getEntry(metaName)?.let { String(zip.getInputStream(it).readBytes()).contains("\"swoop\"") } != true) {
                problems += "Swoop has no $metaName for swoop"
            }
        }
        packages.filterValues { it.size > 1 }.keys.forEach { problems += "package $it is in both jars" }
        if (problems.isNotEmpty()) {
            throw GradleException("Swoop Core / Swoop split ($loader):\n  " + problems.joinToString("\n  "))
        }
    }
}
tasks.named("build") { dependsOn(checkSplit) }

if (swoopRelease) {
    val checkReleaseJar = tasks.register("checkReleaseJar") {
        val jars = listOf(coreJar.flatMap { it.archiveFile }, fullJar.flatMap { it.archiveFile })
        inputs.files(jars)
        doLast {
            val devEnv = Regex("SWOOP_[A-Z_]*(SHOT|SHOTS|CHECK|BENCH|CRASH)|SWOOP_PERF")
            val problems = mutableListOf<String>()
            for (jar in jars) {
                ZipFile(jar.get().asFile).use { zip ->
                    for (e in zip.entries().toList()) {
                        if (e.isDirectory) continue
                        if (e.name.startsWith("com/swoopclient/mc/dev/") || e.name.startsWith("com/swoopclient/mc/core/dev/") || e.name.startsWith("com/swoopclient/mc/perf/dev/") || e.name.startsWith("com/swoopclient/bench/") || e.name == "swoop_bench.mixins.json") {
                            problems += "dev class in the release jar: ${e.name}"
                        } else if (e.name.endsWith(".class")) {
                            val text = String(zip.getInputStream(e).readBytes(), Charsets.ISO_8859_1)
                            devEnv.find(text)?.let { problems += "${e.name} still reads ${it.value}" }
                        }
                    }
                }
            }
            if (problems.isNotEmpty()) {
                throw GradleException("Release jar has dev-only code:\n  " + problems.joinToString("\n  "))
            }
        }
    }
    tasks.named("build") { dependsOn(checkReleaseJar) }
}

// Every jar carries Swoop's licence (AGPL-3.0, the repository's LICENSE) as
// META-INF/LICENSE-swoop.txt.
tasks.withType<Jar>().configureEach {
    metaInf {
        from(rootProject.file("../../LICENSE")) { rename { "LICENSE-swoop.txt" } }
    }
}

// Collect each node's two jars into build/libs at the root, for scripts/sync-mods.sh:
// swoop-core-<mc>-<loader>.jar and swoop-<mc>-<loader>.jar.
tasks.register<Copy>("collectJar") {
    group = "build"
    dependsOn(checkSplit)
    from(coreJar.flatMap { it.archiveFile }) { rename { "swoop-core-$mc-$loader.jar" } }
    from(fullJar.flatMap { it.archiveFile }) { rename { "swoop-$mc-$loader.jar" } }
    into(rootProject.layout.buildDirectory.dir("libs"))
}
tasks.named("build") { finalizedBy("collectJar") }
