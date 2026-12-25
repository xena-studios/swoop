// Commands from the macOS menu bar (crates/swoop-desktop/src/menu.rs). Rust handles the ones
// that need no screen (Quit, folders, web pages); everything else arrives here as an
// `swoop:menu` event with the item's id.
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "@/components/ui/toast";
import { reportProblem } from "@/lib/help";
import { stopInstance } from "@/lib/live";
import { queryClient } from "@/lib/queries";
import { loadSelected } from "@/lib/selected";
import { call, type Instance, on } from "@/lib/swoop";
import { updateKey } from "@/lib/updates";

/** The instance Play and Stop act on: the one picked on Home, else the newest. */
async function selectedInstance(): Promise<string | null> {
  const list = await queryClient.fetchQuery({
    queryKey: ["instances"],
    queryFn: () => call("list_instances"),
  });
  const picked = loadSelected();
  return list.find((i) => i.name === picked)?.name ?? list[0]?.name ?? null;
}

export function useMenuCommands() {
  const navigate = useNavigate();

  useEffect(() => {
    const run = async (id: string) => {
      switch (id) {
        case "home":
          return navigate({ to: "/" });
        case "instances":
          return navigate({ to: "/instances" });
        case "mods":
          return navigate({ to: "/mods" });
        case "wardrobe":
          return navigate({ to: "/wardrobe" });
        case "store":
          return navigate({ to: "/store" });
        case "host":
          return navigate({ to: "/host" });
        case "settings":
          return navigate({ to: "/settings" });
        case "new":
          return navigate({ to: "/instances/new" });
        case "import":
          return navigate({ to: "/instances/new", search: { step: "import" } });
        // Joining has one home: the Join box on Play.
        case "join":
          return navigate({ to: "/", search: { join: true } });
        case "updates": {
          // Check now; Settings → Updates shows the details and the banner offers the restart.
          const s = await call("app_update_check");
          queryClient.setQueryData(updateKey, s);
          if (s.available)
            return toast.success(
              `Swoop ${s.available.version} is out`,
              s.ready ? "It's downloaded. Restart when you're ready." : "Downloading it now.",
            );
          return toast.success(`Swoop ${s.currentVersion} is the newest version`);
        }
        case "play":
        case "stop":
        case "game-folder":
        case "console": {
          const name = await selectedInstance();
          if (!name) return toast.error("No instances yet", "Make one first: File → New Instance.");
          if (id === "play") return call("play", { name, server: null });
          if (id === "stop") return stopInstance(name);
          if (id === "game-folder") return call("open_instance_folder", { name });
          return navigate({ to: "/instances/$name", params: { name }, search: { tab: "console" } });
        }
        case "report":
          return reportProblem();
      }
    };
    const onMenu = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      run(id).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        toast.error("That didn't work", message);
      });
    };
    window.addEventListener("swoop:menu", onMenu);
    // A command chosen while the window was closed (it reopens for it).
    void call("menu_pending").then((id) => {
      if (id) onMenu(new CustomEvent("swoop:menu", { detail: id }));
    });
    return () => window.removeEventListener("swoop:menu", onMenu);
  }, [navigate]);
}

/** Goes to a game's page as it starts, and stays there while it runs: its Playing tab, or, with
 *  "Show the console when it starts" (Edit instance), its Console from the first line. Only
 *  from where games are started; anything else you've moved on to isn't interrupted. */
export function useFollowGame() {
  const navigate = useNavigate();
  const router = useRouter();
  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    void on("game-state", (p) => {
      if (p.state === "stopped") return;
      const list = queryClient.getQueryData<Instance[]>(["instances"]);
      const console = list?.find((i) => i.name === p.instance)?.launch?.show_console ?? false;
      if (console !== (p.state === "installing")) return;
      const at = router.state.location.pathname;
      const page = `/instances/${p.instance}`;
      if (!console && ![...START_FROM, page].includes(decodeURIComponent(at))) return;
      void navigate({
        to: "/instances/$name",
        params: { name: p.instance },
        search: { tab: console ? "console" : "playing" },
      });
    }).then((u) => {
      if (gone) u();
      else stop = u;
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, [navigate, router]);
}
const START_FROM = ["/", "/instances", "/instances/"];
