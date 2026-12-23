pluginManagement {
    repositories {
        maven("https://maven.fabricmc.net/") { name = "Fabric" }
        maven("https://maven.kikugie.dev/releases") { name = "KikuGie Releases" }
        maven("https://maven.neoforged.net/releases") { name = "NeoForged" }
        gradlePluginPortal()
        mavenCentral()
    }
}

plugins {
    id("dev.kikugie.stonecutter") version "0.10.1"
    id("dev.kikugie.loom-back-compat") version "0.4.3"
}

// The Swoop mods for modern Minecraft (Swoop Core + Swoop), one source tree for several
// versions and loaders (Stonecutter). Its own build because Loom for 26.x needs Gradle 9.9 and
// a JDK 25 runtime, while the 1.8.9 mod (../swoop-1.8.9) stays on the shared ../ build.
// Shared logic comes from ../swoop-common; src/main is loader-agnostic Minecraft code and
// src/loader/<loader> the thin layer per loader. Each node is "<minecraft>-<loader>" with its
// own build script (build.<loader>.gradle.kts) and versions/<node>/gradle.properties.
// Quilt runs the Fabric jars.
stonecutter {
    create(rootProject) {
        fun node(mc: String, loader: String) = version("$mc-$loader", mc).buildscript("build.$loader.gradle.kts")
        node("26.4.1", "fabric")
        node("26.3", "fabric")
        node("26.2", "fabric")
        node("26.1.2", "fabric")
        node("1.21.11", "fabric")
        node("1.21.10", "fabric")
        node("1.21.8", "fabric")
        node("1.21.5", "fabric")
        node("1.21.4", "fabric")
        node("1.21.3", "fabric")
        node("1.21.1", "fabric")
        node("1.20.6", "fabric")
        node("1.20.4", "fabric")
        node("1.20.2", "fabric")
        node("1.20.1", "fabric")
        node("1.19.4", "fabric")
        node("1.19.3", "fabric")
        node("1.19.2", "fabric")
        node("1.18.2", "fabric")
        node("1.17.1", "fabric")
        node("1.16.5", "fabric")
        node("1.15.2", "fabric")
        node("1.14.4", "fabric")
        // Legacy Fabric 1.13.2, on Mojang-style names (docs/modern-status.md, "Minecraft 1.13.2").
        node("1.13.2", "fabric")
        node("26.4", "neoforge") // NeoForge has no 26.4.1 build
        node("26.3", "neoforge")
        node("26.2", "neoforge")
        node("26.1.2", "neoforge")
        node("1.21.11", "neoforge")
        node("1.21.10", "neoforge")
        node("1.21.8", "neoforge")
        node("1.21.5", "neoforge")
        node("1.21.4", "neoforge")
        node("1.21.3", "neoforge")
        node("1.21.1", "neoforge")
        node("1.20.6", "neoforge")
        node("1.20.4", "neoforge")
        node("1.20.2", "neoforge")
        node("1.20.1", "forge")
        // More Forge nodes (docs/modern-status.md, "Forge versions by node").
        // 1.20.2+ (Loom; 1.20.2-1.20.4 remapped to SRG, 1.20.6+ on Mojang names as built).
        version("26.4.1-forge", "26.4.1").buildscript("build.forge-loom.gradle.kts")
        version("26.3-forge", "26.3").buildscript("build.forge-loom.gradle.kts")
        version("26.2-forge", "26.2").buildscript("build.forge-loom.gradle.kts")
        version("26.1.2-forge", "26.1.2").buildscript("build.forge-loom.gradle.kts")
        version("1.21.11-forge", "1.21.11").buildscript("build.forge-loom.gradle.kts")
        version("1.21.10-forge", "1.21.10").buildscript("build.forge-loom.gradle.kts")
        version("1.21.8-forge", "1.21.8").buildscript("build.forge-loom.gradle.kts")
        version("1.21.5-forge", "1.21.5").buildscript("build.forge-loom.gradle.kts")
        version("1.21.4-forge", "1.21.4").buildscript("build.forge-loom.gradle.kts")
        version("1.21.3-forge", "1.21.3").buildscript("build.forge-loom.gradle.kts")
        version("1.21.1-forge", "1.21.1").buildscript("build.forge-loom.gradle.kts")
        version("1.20.6-forge", "1.20.6").buildscript("build.forge-loom.gradle.kts")
        version("1.20.4-forge", "1.20.4").buildscript("build.forge-loom.gradle.kts")
        version("1.20.2-forge", "1.20.2").buildscript("build.forge-loom.gradle.kts")
        node("1.19.4", "forge")
        node("1.19.3", "forge")
        node("1.19.2", "forge")
        node("1.18.2", "forge")
        node("1.17.1", "forge")
        // 1.15.2-1.16.5 run on MCP/SRG names: built with Loom too, remapped to SRG.
        version("1.16.5-forge", "1.16.5").buildscript("build.forge-loom.gradle.kts")
        version("1.15.2-forge", "1.15.2").buildscript("build.forge-loom.gradle.kts")
        // Forge 1.14.4 ships no Mixin: Swoop Core boots it (docs/modern-status.md, "Mixin on Forge 1.14.4").
        version("1.14.4-forge", "1.14.4").buildscript("build.forge-loom.gradle.kts")
        version("1.13.2-forge", "1.13.2").buildscript("build.forge-loom.gradle.kts")
        vcsVersion = "26.4.1-fabric"
    }
}

rootProject.name = "swoop-modern"
