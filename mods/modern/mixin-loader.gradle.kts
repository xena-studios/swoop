// Swoop's Mixin loader for Forge 1.13.2 (src/mixinLoader; docs/modern-status.md, "Mixin on Forge
// 1.13.2"): its own jar, swoop-mixin-<mc>-forge.jar, holding Mixin and a ModLauncher 2 service
// that starts it. Applied by build.forge-loom.gradle.kts on nodes with deps.mixin_loader (the
// ModLauncher version to build against).
import java.util.zip.ZipFile

val mc = extra["swoop.mc"] as String
val mixinVersion = "0.8.5"
val sourceSets = the<SourceSetContainer>()

repositories {
    exclusiveContent {
        forRepository { maven("https://maven.minecraftforge.net/") { name = "Forge (ModLauncher)" } }
        filter { includeGroup("cpw.mods") }
    }
}

val loaderSet = sourceSets.create("mixinLoader") {
    java.setSrcDirs(listOf(rootProject.file("src/mixinLoader/java")))
    resources.setSrcDirs(listOf(rootProject.file("src/mixinLoader/resources")))
}
val mixinShaded: Configuration by configurations.creating { isTransitive = false }
dependencies {
    "mixinLoaderCompileOnly"("cpw.mods:modlauncher:${property("deps.mixin_loader")}")
    "mixinLoaderCompileOnly"("net.sf.jopt-simple:jopt-simple:5.0.4")
    "mixinLoaderCompileOnly"("org.apache.logging.log4j:log4j-api:2.15.0")
    "mixinLoaderCompileOnly"("org.ow2.asm:asm-tree:6.2")
    "mixinLoaderCompileOnly"("org.spongepowered:mixin:$mixinVersion") { isTransitive = false }
    mixinShaded("org.spongepowered:mixin:$mixinVersion")
    // Mixin also uses ASM's util and analysis parts, which Forge 1.13.2 doesn't ship (it has ASM
    // 6.2's core, commons and tree): the same version's.
    mixinShaded("org.ow2.asm:asm-util:6.2")
    mixinShaded("org.ow2.asm:asm-analysis:6.2")
}
tasks.named<JavaCompile>(loaderSet.compileJavaTaskName) {
    options.release = 8
}

val mixinLoaderJar = tasks.register<Jar>("mixinLoaderJar") {
    group = "build"
    archiveBaseName = "swoop-mixin"
    archiveVersion = "${project.version}-forge"
    destinationDirectory = layout.buildDirectory.dir("split")
    from(loaderSet.output)
    // Mixin itself, without its signature (repackaged), its own ModLauncher services (for
    // ModLauncher 4+; the loader's replace them) and the classes newer than Java 8 (ModLauncher 9's).
    from(mixinShaded.elements.map { e -> e.map { zipTree(it) } }) {
        exclude("META-INF/MANIFEST.MF", "META-INF/*.SF", "META-INF/*.RSA", "META-INF/*.DSA", "META-INF/services/**", "module-info.class")
        exclude("org/spongepowered/asm/launch/MixinLaunchPlugin.class", "org/spongepowered/asm/launch/MixinTransformationService.class")
        exclude("org/spongepowered/asm/launch/platform/container/ContainerHandleModLauncherEx*")
        rename("LICENSE.txt", "LICENSE-mixin.txt")
    }
    from(rootProject.file("../licenses/asm.txt")) { into("META-INF"); rename { "LICENSE-asm.txt" } }
    manifest.attributes(
        "Implementation-Title" to "Swoop Mixin loader",
        "Implementation-Version" to project.version.toString(),
    )
    duplicatesStrategy = DuplicatesStrategy.EXCLUDE
}

/** FML 1.13 drops a jar holding a class newer than Java 8, and ModLauncher must find the loader's services. */
val checkMixinLoader = tasks.register("checkMixinLoader") {
    val jar = mixinLoaderJar.flatMap { it.archiveFile }
    inputs.file(jar)
    doLast {
        val problems = mutableListOf<String>()
        ZipFile(jar.get().asFile).use { zip ->
            for (e in zip.entries().toList()) {
                if (!e.name.endsWith(".class")) continue
                val head = zip.getInputStream(e).use { it.readNBytes(8) }
                val major = ((head[6].toInt() and 0xFF) shl 8) or (head[7].toInt() and 0xFF)
                if (major > 52) problems += "${e.name} is a Java ${major - 44} class"
            }
            for (s in listOf("cpw.mods.modlauncher.api.ITransformationService", "org.spongepowered.asm.service.IMixinService",
                    "org.spongepowered.asm.service.IGlobalPropertyService")) {
                if (zip.getEntry("META-INF/services/$s") == null) problems += "no service file for $s"
            }
        }
        if (problems.isNotEmpty()) throw GradleException("Swoop Mixin loader:\n  " + problems.joinToString("\n  "))
    }
}

tasks.register<Copy>("collectMixinLoader") {
    dependsOn(checkMixinLoader)
    from(mixinLoaderJar.flatMap { it.archiveFile }) { rename { "swoop-mixin-$mc-forge.jar" } }
    into(rootProject.layout.buildDirectory.dir("libs"))
}
tasks.named("build") { finalizedBy("collectMixinLoader") }
