// Fabric nodes (Quilt runs these jars too). loom-back-compat picks the right Loom:
// fabric-loom-remap with Mojang mappings before 26.x, unobfuscated fabric-loom from 26.x.
// The shared part of the build is in swoop.gradle.kts.
plugins {
    id("dev.kikugie.loom-back-compat")
}

val mc = sc.current.version
sc.constants.match("fabric", "fabric", "neoforge", "forge")
base.archivesName = "swoop-modern"

repositories {
    mavenCentral()
    exclusiveContent {
        forRepository { maven("https://api.modrinth.com/maven") }
        filter { includeGroup("maven.modrinth") }
    }
}

apply(from = rootProject.file("mojang-names.gradle.kts"))
dependencies {
    minecraft("com.mojang:minecraft:${property("deps.minecraft")}")
    if (findProperty("deps.mojang_names") == null) loomx.applyMojangMappings()
    modImplementation("net.fabricmc:fabric-loader:${property("deps.fabric_loader")}")
    // No Fabric API: the launcher injects these jars into plain Fabric instances, so they only
    // use Minecraft and Mixin. They still work next to Fabric API when a player has it.
    // Mod Menu's API, for its Config button (only loaded when Mod Menu is installed; none for 1.13.2).
    findProperty("deps.modmenu")?.let { modCompileOnly("maven.modrinth:modmenu:$it") }
}

extra["swoop.mc"] = mc
extra["swoop.loader"] = "fabric"
extra["swoop.modJar"] = loomx.modJar.flatMap { (it as AbstractArchiveTask).archiveFile }
apply(from = rootProject.file("swoop.gradle.kts"))
