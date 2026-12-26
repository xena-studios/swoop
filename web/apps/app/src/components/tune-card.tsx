// What to change so an instance runs well on this computer, each with a button that does it.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/card";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { queries } from "@/lib/queries";
import { call, type Instance, type Suggestion } from "@/lib/swoop";
import { hideSuggestion, shownSuggestions, suggestionText, tuneQuery } from "@/lib/tune";

const canApply = (s: Suggestion) => s.kind !== "out_of_room";

export function TuneCard({
  inst,
  running,
  onlyChanges = false,
}: {
  inst: Instance;
  running: boolean;
  /** Nothing at all when there's nothing to change. */
  onlyChanges?: boolean;
}) {
  const client = useQueryClient();
  const report = useQuery(tuneQuery(inst));
  const [, setHides] = useState(0);
  const apply = useMutation({
    mutationFn: (kinds: Suggestion["kind"][]) => call("tune_apply", { name: inst.name, kinds }),
    onSuccess: async (_, kinds) => {
      await client.invalidateQueries({ queryKey: queries.instances().queryKey });
      await client.invalidateQueries({ queryKey: ["tune", inst.name] });
      toast.success(
        kinds.length > 1 ? "All changed" : "Changed",
        "It's in place the next time you play.",
      );
    },
    onError: (e) => toast.error("Couldn't change it", e.message),
  });
  if (!report.data) return null;
  const { memory, cores } = report.data;
  const list = shownSuggestions(inst.name, report.data.suggestions);
  const computer = `${memory.system > 0 ? `${Math.round(memory.system / 1024)} GB of memory, ` : ""}${cores} processor cores`;

  if (list.length === 0)
    return onlyChanges ? null : (
      <div className="chunky flex items-center gap-4 p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-md bg-sunken text-brand">
          <Check aria-hidden="true" className="size-5" />
        </span>
        <div>
          <p className="font-extrabold">Set up well for this computer</p>
          <p className="text-sm text-muted-foreground">{computer}</p>
        </div>
      </div>
    );

  const doable = list.filter(canApply);
  const busy = running || apply.isPending;
  return (
    <Card
      title="Run better on this computer"
      subtitle={running ? "You can change these once the game is closed." : computer}
      actions={
        doable.length > 1 && (
          <Button size="sm" disabled={busy} onClick={() => apply.mutate(doable.map((s) => s.kind))}>
            Change all
          </Button>
        )
      }
      bodyClassName="flex flex-col divide-y p-0"
    >
      {list.map((s) => {
        const { title, body } = suggestionText(s, inst);
        return (
          <div key={s.kind} className="flex items-center gap-3 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="font-bold">{title}</p>
              <p className="text-sm text-muted-foreground">{body}</p>
            </div>
            {canApply(s) && (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                aria-label={`Change: ${title}`}
                onClick={() => apply.mutate([s.kind])}
              >
                Change
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Hide: ${title}`}
              tip="Hide"
              onClick={() => {
                hideSuggestion(inst.name, s);
                setHides((n) => n + 1);
              }}
            >
              <X />
            </Button>
          </div>
        );
      })}
    </Card>
  );
}
