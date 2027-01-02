import { useCallback, useEffect, useMemo, useState } from "react";

export function useSelection(allIds: string[]) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const key = allIds.join(",");
  useEffect(() => {
    setSel(prev => {
      const allowed = new Set(key ? key.split(",") : []);
      const next = new Set([...prev].filter(id => allowed.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [key]);

  const toggle = useCallback((id: string) => {
    setSel(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);
  const add = useCallback((ids: string[]) => setSel(prev => new Set([...prev, ...ids])), []);
  const clear = useCallback(() => setSel(new Set()), []);
  const selected = useMemo(() => allIds.filter(id => sel.has(id)), [allIds, sel]);
  return { sel, toggle, add, clear, selected, count: sel.size };
}

export function usePagination(total: number, pageSize: number) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
  const slice = useCallback(<T>(items: T[]) => items.slice((page - 1) * pageSize, page * pageSize), [page, pageSize]);
  return { page, setPage, pages, slice };
}