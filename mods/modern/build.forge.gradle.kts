// Forge nodes (ModDevGradle Legacy, for Forge 1.20.1). The jar is reobfuscated to SRG names, and
// the mixins carry a refmap from the Mixin annotation processor. The shared part of the build
// is in swoop.gradle.kts.
plugins {
    id("net.neoforged.moddev.legacyforge") version "2.0.151"
}

val mc = sc.current.version
sc.constants.match("forge", "fabric", "neoforge", "forge")
base.archivesName = "swoop-modern"

repositories {
    maven("https://repo.spongepowered.org/repository/maven-public/") { name = "Sponge" }
}

legacyForge {
    version = property("deps.forge").toString()
}

mixin {
    add(sourceSets.main.get(), "swoop.refmap.json")
    config("swoop_core.mixins.json")
    config("swoop_cosmetics.mixins.json")
    config("swoop.mixins.json")
    config("swoop_skins.mixins.json")
}

dependencies {
    annotationProcessor("org.spongepowered:mixin:0.8.5:processor")
}

// Forge's Minecraft tools for Java 8 and 16 versions (1.17 and older) run on JDK 17: CI and dev
// machines have no JDK 8 or 16 for Gradle.
if (property("deps.java").toString().toInt() < 17) {
    val jdk17 = javaToolchains.launcherFor { languageVersion = JavaLanguageVersion.of(17) }
    tasks.withType<net.neoforged.nfrtgradle.CreateMinecraftArtifacts>().configureEach {
        toolsJavaExecutable = jdk17.map { it.executablePath.asFile.absolutePath }
    }
}

extra["swoop.mc"] = mc
extra["swoop.loader"] = "forge"
extra["swoop.modJar"] = tasks.named<Jar>("reobfJar").flatMap { it.archiveFile }
apply(from = rootProject.file("swoop.gradle.kts"))
