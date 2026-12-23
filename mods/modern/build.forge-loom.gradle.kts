// Forge nodes that ModDevGradle Legacy (1.17-1.20.1 only) can't build, and ForgeGradle doesn't
// run on Gradle 9: Loom provides the game with Mojang names (as for the Fabric nodes) and Forge's
// jars are added to compile against. Per node (versions/<node>/gradle.properties):
//   deps.forge_libs  Forge's libraries to compile against (FML, event bus, Mixin), comma-separated.
//   deps.forge_mcp   MCPConfig version, for Forge versions that run with SRG names (1.15.2-1.16.5,
//                    1.20.2-1.20.4): Forge's API jar is remapped SRG -> Mojang to compile against
//                    and the finished jar Mojang -> SRG, Mixin annotations included (no refmap), by
//                    src/forgeTools (ForgeMcpRemap). Without it (1.20.6+) Forge runs with Mojang
//                    names and the jar ships as built.
//   deps.forge_dist_stub  true before 1.17, where Forge's Dist enum comes with its game patches.
// The shared part of the build is in swoop.gradle.kts.
plugins {
    id("dev.kikugie.loom-back-compat")
}

val mc = sc.current.version
sc.constants.match("forge", "fabric", "neoforge", "forge")
base.archivesName = "swoop-modern"

repositories {
    exclusiveContent {
        forRepository { maven("https://maven.minecraftforge.net/") { name = "Forge" } }
        filter {
            includeGroup("net.minecraftforge")
            includeGroup("de.oceanlabs.mcp")
        }
    }
    maven("https://repo.spongepowered.org/repository/maven-public/") { name = "Sponge" }
}

val forgeVersion = property("deps.forge").toString()
val mcpVersion = findProperty("deps.forge_mcp")?.toString()
val sourceSets = the<SourceSetContainer>()

apply(from = rootProject.file("mojang-names.gradle.kts"))
dependencies {
    "minecraft"("com.mojang:minecraft:$mc")
    if (findProperty("deps.mojang_names") == null) loomx.applyMojangMappings()
    for (lib in property("deps.forge_libs").toString().split(',').map { it.trim() }.filter { it.isNotEmpty() }) {
        "compileOnly"(lib) { isTransitive = false }
    }
}

if (findProperty("deps.forge_dist_stub") == "true") {
    val forgeStubs = sourceSets.create("forgeStubs") {
        java.setSrcDirs(listOf(rootProject.file("src/forgeStubs/java")))
        resources.setSrcDirs(emptyList<File>())
    }
    dependencies { "compileOnly"(forgeStubs.output) }
}

// No Fabric jar: Loom's remapJar (to intermediary) isn't used.
tasks.matching { it.name == "remapJar" || it.name == "remapSourcesJar" }.configureEach { enabled = false }

val forgeBuild = layout.buildDirectory.dir("forge")
val forgeApi: Configuration by configurations.creating { isTransitive = false }
dependencies { forgeApi("net.minecraftforge:forge:$forgeVersion:universal") }

if (mcpVersion == null) {
    // Mojang names at run time: compile against Forge's jar as it is, ship the jar as built.
    dependencies { "compileOnly"(files(forgeApi)) }
    extra["swoop.modJar"] = tasks.named<Jar>("jar").flatMap { it.archiveFile }
} else {
    val forgeTools = sourceSets.create("forgeTools") {
        java.setSrcDirs(listOf(rootProject.file("src/forgeTools/java")))
        resources.setSrcDirs(emptyList<File>())
    }
    val mcpConfig: Configuration by configurations.creating { isTransitive = false }
    val forgeToolsLibs: Configuration by configurations.creating
    configurations[forgeTools.compileClasspathConfigurationName].extendsFrom(forgeToolsLibs)
    configurations[forgeTools.runtimeClasspathConfigurationName].extendsFrom(forgeToolsLibs)
    dependencies {
        mcpConfig("de.oceanlabs.mcp:mcp_config:$mcpVersion@zip")
        forgeToolsLibs("net.fabricmc:mapping-io:0.8.0")
        forgeToolsLibs("net.fabricmc:tiny-remapper:0.15.0")
    }

    // Loom's game mappings (official, intermediary, named) and MCPConfig's joined.tsrg.
    val loomTiny = provider {
        // Loom's classes live in another class loader: reach them by reflection.
        val loom = extensions.getByName("loom")
        val config = loom.javaClass.getMethod("getMappingConfiguration").invoke(loom)
        (config.javaClass.getField("tinyMappings").get(config) as java.nio.file.Path).toFile()
    }
    val tsrg = tasks.register<Copy>("mcpTsrg") {
        from(mcpConfig.elements.map { zipTree(it.single()) }) { include("config/joined.tsrg"); eachFile { path = name } }
        into(forgeBuild.map { it.dir("mcp") })
    }
    val tsrgFile = forgeBuild.map { it.file("mcp/joined.tsrg") }

    // Forge's universal jar with Mojang names, compiled against (never shipped).
    val forgeApiNamed = forgeBuild.map { it.file("forge-api-named.jar") }
    val remapForgeApi = tasks.register<JavaExec>("remapForgeApi") {
        dependsOn(tsrg, forgeTools.classesTaskName)
        inputs.files(forgeApi)
        outputs.file(forgeApiNamed)
        classpath = forgeTools.runtimeClasspath
        mainClass = "com.swoopclient.buildtools.ForgeMcpRemap"
        argumentProviders.add(CommandLineArgumentProvider {
            listOf("api", forgeApi.singleFile.path, forgeApiNamed.get().asFile.path, loomTiny.get().path, tsrgFile.get().asFile.path)
        })
    }
    dependencies { "compileOnly"(files(forgeApiNamed).builtBy(remapForgeApi)) }

    // The finished jar, Mojang names -> SRG.
    val srgJar = forgeBuild.map { it.file("swoop-modern-$mc-forge-srg.jar") }
    val remapToSrg = tasks.register<JavaExec>("remapToSrg") {
        dependsOn(tsrg, forgeTools.classesTaskName)
        val jar = tasks.named<Jar>("jar").flatMap { it.archiveFile }
        inputs.file(jar)
        outputs.file(srgJar)
        classpath = forgeTools.runtimeClasspath
        mainClass = "com.swoopclient.buildtools.ForgeMcpRemap"
        val cpFile = forgeBuild.map { it.file("remap-classpath.txt") }
        val compileClasspath = sourceSets["main"].compileClasspath
        doFirst {
            cpFile.get().asFile.writeText(compileClasspath.files.joinToString("\n"))
        }
        argumentProviders.add(CommandLineArgumentProvider {
            listOf("mod", jar.get().asFile.path, srgJar.get().asFile.path, loomTiny.get().path, tsrgFile.get().asFile.path, cpFile.get().asFile.path)
        })
    }
    extra["swoop.modJar"] = remapToSrg.map { RegularFile { srgJar.get().asFile } }
}

extra["swoop.mc"] = mc
extra["swoop.loader"] = "forge"
extra["swoop.refmap"] = false
apply(from = rootProject.file("swoop.gradle.kts"))
// Forge 1.13.2 ships no Mixin: Swoop's own loader (deps.mixin_loader, the ModLauncher version).
if (findProperty("deps.mixin_loader") != null) apply(from = rootProject.file("mixin-loader.gradle.kts"))
