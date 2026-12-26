# JVM tuning

What Swoop passes to Java, and the measurements behind it. Code: `crates/swoop-core/src/jvm.rs`.

## Garbage collector

| Java | Minecraft | Swoop passes |
|---|---|---|
| 8 | 1.16.5 and older | nothing: the JVM default (Parallel GC) |
| 17, 21, 25 | 1.17 and newer | `-XX:+UnlockExperimentalVMOptions -XX:+UseG1GC -XX:G1NewSizePercent=20 -XX:G1ReservePercent=20 -XX:MaxGCPauseMillis=50 -XX:G1HeapRegionSize=32M` |

The Java 17+ flags are the ones Mojang's own launcher passes, so players get the same JVM behaviour
as in the vanilla launcher. G1 is already the default collector there; these set its pause goal
and young-generation sizing.

If an instance's custom JVM arguments choose a collector (`-XX:+UseZGC`, `-XX:+UseParallelGC`, …),
Swoop passes no GC flags at all, since two collectors stop the JVM from starting.

### Measurements (1.8.9, Java 8, 2 GB heap)

The 1.8.9 benchmark (`SWOOP_BENCH`, `mods/swoop-1.8.9/.../mc/perf/dev/Bench.java`): a fixed-seed world,
30 s of a slow camera turn over a built-up village, then 20 s with F3 and a full chat. Apple
Silicon Mac, 854x480 window, Swoop's performance modules on. The machine was busy (load average
9 to 45 from other work), so single runs are noisy; these are medians.

| Config | Runs | Avg FPS | 1% low FPS | p99 frame | Time in GC | Retained heap |
|---|---|---|---|---|---|---|
| Parallel GC (Java 8 default) | 4 | 101.7 | 27.1 | 24.4 ms | 118 ms | 207 MB |
| G1, Mojang launcher flags | 4 | 89.7 | 22.0 | 30.9 ms | 164 ms | 206 MB |
| G1 + `-XX:+ExplicitGCInvokesConcurrent` | 2 | 84.9 | 15.4 | 41.3 ms | 476 ms | 268 MB |

- G1 didn't beat Parallel GC on 1.8.9. Its live set is small (about 200 MB), so Parallel's young
  collections are short. Java 8 keeps its default.
- `ExplicitGCInvokesConcurrent` was clearly worse on every measure, so it's not used.
- Startup (JVM start to title screen) and chunk loading didn't differ beyond noise.

Not measured: Java 17+ (the benchmark is 1.8.9 only). Generational ZGC isn't used: it has no
compressed object pointers (bigger heap for the same world) and more GC threads compete with the
game; nothing here shows it beating G1 at Minecraft's 2 to 8 GB heaps.

## Memory

`jvm::advise` picks `-Xmx` from the instance and the computer's RAM. A bigger heap isn't faster:
collections touch more memory and the OS has less.

| Instance | Wanted |
|---|---|
| 1.12.2 and older (1.8.9 PvP) | 2 GB |
| 1.13 and newer, vanilla or Swoop Essentials | 3 GB |
| Modpack, up to 60 mods | 4 GB |
| Modpack, up to 150 mods | 6 GB |
| Bigger modpacks | 8 GB |

Capped at the smaller of RAM minus 2 GB and 60% of RAM (never under 1 GB), rounded down to 512 MB,
and the suggestion to a step of the memory slider.
No `-Xms`: the heap starts small and grows, which keeps the game's footprint low on small packs.

The app gets the numbers from the `memory_advice` command; the CLI uses them when `--memory` isn't
given.

### Learned from the game

Java notes its collections in `logs/swoop-gc.log` in the game folder while the game runs. When
it closes after at least 5 minutes, `tune.rs` keeps two numbers on the instance and deletes the
file: how much of the time the game stood still to collect memory, and how full the heap was
after a full collection. Standing still 5% of the time or more, or keeping 70% of the heap or
more, means it's too small: the instance's page suggests the next size up, if the computer has
it. The first 90 seconds don't count.

The same card ("Run better on this computer") also names memory the computer can't spare, an
Intel Java on an ARM computer, and render distance, simulation distance and Fabulous graphics
that ask too much of a small one. Nothing changes until the player presses Change.

## Custom JVM arguments

Each instance has `jvm_args` (in `instance.json`), passed after Swoop's own, so `-Xmx` there wins.
CLI: `swoop launch 1.8.9 --jvm-arg=-XX:+UseZGC`.
