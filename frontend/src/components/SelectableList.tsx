import type { ReactNode } from "react";
import { CaretLeft, CaretRight, Check } from "@phosphor-icons/react";
import { usePagination } from "../lib/useSelection";

export function SelectBox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={onChange}
      className={`shrink-0 w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${checked ? "bg-accent border-accent text-accent-ink" : "border-faint bg-raised hover:border-accent"}`}>
      {checked && <Check size={12} weight="bold" />}
    </button>
  );
}

interface Selection {
  sel: Set<string>;
  add: (ids: string[]) => void;
  clear: () => void;
  count: number;
}

export function SelectableList<T>({ items, getId, pageSize = 12, selection, render, toolbar, empty }: {
  items: T[];
  getId: (t: T) => string;
  pageSize?: number;
  selection: Selection;
  render: (pageItems: T[]) => ReactNode;
  toolbar?: ReactNode;
  empty?: ReactNode;
}) {
  const { page, setPage, pages, slice } = usePagination(items.length, pageSize);
  const pageItems = slice(items);
  if (!items.length) return <>{empty}</>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-ghost btn-sm" onClick={() => selection.add(pageItems.map(getId))}>Select this page</button>
        <button className="btn-ghost btn-sm" onClick={() => selection.add(items.map(getId))}>Select all {items.length}</button>
        <button className="btn-ghost btn-sm" onClick={selection.clear} disabled={!selection.count}>Clear</button>
        <span className="text-[12px] text-soft ml-1 font-medium">{selection.count} of {items.length} selected</span>
        {toolbar && <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div>}
      </div>
      {render(pageItems)}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button className="btn-ghost btn-sm px-2!" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
            <CaretLeft size={14} weight="bold" />
          </button>
          <span className="text-[13px] text-soft">Page <span className="mono text-ink">{page}</span> of {pages}</span>
          <button className="btn-ghost btn-sm px-2!" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">
            <CaretRight size={14} weight="bold" />
          </button>
        </div>
      )}
    </div>
  );
}