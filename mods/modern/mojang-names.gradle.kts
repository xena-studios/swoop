// Versions without Mojang's mappings (1.13.2): the node names its own mappings
// (deps.mojang_names, a jar in mappings/ made by scripts/mojang-names-1.13.py; bump its version
// when it's made again, Loom caches by it) and the intermediary Loom pairs with them
// (deps.intermediary_url, Legacy Fabric's). Applied by the Loom build scripts; nodes without
// deps.mojang_names use Mojang's mappings as before.
val names = findProperty("deps.mojang_names")?.toString()
if (names != null) {
    val loom = extensions.getByName("loom")
    findProperty("deps.intermediary_url")?.let { url ->
        // Loom's classes live in another class loader: reach the property by reflection.
        @Suppress("UNCHECKED_CAST")
        (loom.javaClass.getMethod("getIntermediaryUrl").invoke(loom) as Property<String>).set(url.toString())
    }
    repositories {
        exclusiveContent {
            forRepository {
                maven(rootProject.file("mappings")) {
                    name = "Swoop mappings"
                    metadataSources { artifact() }
                }
            }
            filter { includeModule("com.swoopclient", "mojang-names") }
        }
    }
    dependencies { "mappings"(names) }
}
