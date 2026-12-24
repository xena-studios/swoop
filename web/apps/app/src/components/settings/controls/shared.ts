// What several settings' controls use.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { type Prefs, powerQueries, savePrefs } from "@/lib/power";

/** Swoop's preferences (lib/power.ts) and a save that merges into them. */
export function usePrefs() {
  const qc = useQueryClient();
  const prefs = useQuery(powerQueries.prefs());
  const save = useMutation({
    mutationFn: (next: Partial<Prefs>) => savePrefs(qc, next),
    onError: (e) => toast.error("Couldn't save", e.message),
  });
  return { prefs: prefs.data, save };
}

/** Runs one of Swoop's actions and says so when it fails. */
export const run = (what: () => Promise<unknown>) => () =>
  void what().catch((e: unknown) =>
    toast.error("That didn't work", e instanceof Error ? e.message : String(e)),
  );
