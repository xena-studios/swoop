// "Show advanced options" (Settings → General, off by default; docs/PRODUCT.md). Every screen
// that hides power-user controls behind it reads this one hook, so the switch reveals them
// everywhere at once.
import { useQuery } from "@tanstack/react-query";
import { powerQueries } from "@/lib/power";

export function useAdvanced(): boolean {
  const prefs = useQuery({ ...powerQueries.prefs(), staleTime: 60_000 });
  return prefs.data?.show_advanced ?? false;
}
