// The import step: a modpack file, or instances from another launcher.
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, FileArchive, Upload } from "lucide-react";
import { useEffect, useRef } from "react";
import { Card } from "@/components/card";
import type { ChosenPack } from "@/components/creator/choices";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { call } from "@/lib/swoop";

export function ImportStep({
  file,
  chosen,
  onChoose,
  onNext,
}: {
  file: string | undefined;
  chosen: ChosenPack | null;
  onChoose: (p: ChosenPack) => void;
  onNext: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const read = useMutation({
    mutationFn: async (path: string) => ({ path, info: await call("read_mrpack", { path }) }),
    onSuccess: ({ path, info }) =>
      onChoose({
        source: { kind: "file", path },
        title: info.name,
        version: info.version,
        game: info.game,
        loader: info.loader ?? null,
      }),
  });
  const stage = useMutation({
    mutationFn: async (f: File) =>
      call("stage_mrpack", { bytes: new Uint8Array(await f.arrayBuffer()) }),
    onSuccess: (path) => read.mutate(path),
    onError: (e) => toast.error("That isn't a modpack Swoop can read", e.message),
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: read each dropped file once
  useEffect(() => {
    if (file) read.mutate(file);
  }, [file]);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="grid min-h-56 place-items-center rounded-xl border-2 border-dashed border-rule bg-raised/60 p-8 text-center outline-none transition-colors hover:border-brand focus-visible:border-brand"
      >
        <span className="flex flex-col items-center gap-3">
          <Upload className="size-9 text-brand" />
          <span className="display text-2xl">Drop a .mrpack anywhere</span>
          <span className="text-sm text-muted-foreground">or click to pick one</span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept=".mrpack"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) stage.mutate(f);
          e.target.value = "";
        }}
      />
      {(read.isPending || stage.isPending) && (
        <p className="text-muted-foreground">Reading the pack…</p>
      )}
      {read.error && <p className="text-danger-text">{read.error.message}</p>}
      {chosen && chosen.source.kind === "file" && (
        <Card
          bodyClassName="flex items-center gap-4 p-5"
          className="animate-in fade-in duration-300"
        >
          <span className="grid size-14 place-items-center rounded-md bg-sunken">
            <FileArchive className="size-7 text-brand" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-extrabold">{chosen.title}</span>
            <span className="pixel-label">
              {chosen.version} · Minecraft {chosen.game ?? "?"}
            </span>
          </span>
          <Button size="lg" onClick={onNext}>
            Next <ArrowRight />
          </Button>
        </Card>
      )}
    </div>
  );
}
