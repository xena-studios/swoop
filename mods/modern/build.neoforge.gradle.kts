// NeoForge nodes (ModDevGradle). The shared part of the build is in swoop.gradle.kts.
plugins {
    id("net.neoforged.moddev") version "2.0.151"
}

val mc = sc.current.version
sc.constants.match("neoforge", "fabric", "neoforge", "forge")
base.archivesName = "swoop-modern"

// NeoForge 20.2 (1.20.2) has no ModDevGradle bundle: that node compiles against vanilla
// Minecraft from NeoForm (deps.neoform) plus NeoForge's and FML's own jars. Its mixins are
// checked against the NeoForge-patched game separately (docs/modern-status.md).
val neoForm = findProperty("deps.neoform")?.toString()
neoForge {
    if (neoForm != null) {
        neoFormVersion = neoForm
    } else {
        version = property("deps.neoforge").toString()
    }
}
if (neoForm != null) {
    repositories {
        maven("https://repo.spongepowered.org/repository/maven-public/") { name = "Sponge" }
    }
    dependencies {
        "compileOnly"("org.spongepowered:mixin:0.8.5") { isTransitive = false }
        val nf = property("deps.neoforge").toString()
        val fml = property("deps.fml").toString()
        "compileOnly"("net.neoforged:neoforge:$nf:universal") { isTransitive = false }
        for (part in listOf("loader", "core", "language-java", "events")) {
            "compileOnly"("net.neoforged.fancymodloader:$part:$fml") { isTransitive = false }
        }
        "compileOnly"("net.neoforged:bus:${property("deps.neoforge_bus")}") { isTransitive = false }
        "compileOnly"("net.neoforged:neoforgespi:${property("deps.neoforge_spi")}") { isTransitive = false }
    }
}

extra["swoop.mc"] = mc
extra["swoop.loader"] = "neoforge"
extra["swoop.modJar"] = tasks.named<Jar>("jar").flatMap { it.archiveFile }
apply(from = rootProject.file("swoop.gradle.kts"))
