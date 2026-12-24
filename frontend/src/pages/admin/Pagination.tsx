import { ChevronLeft, ChevronRight } from "lucide-react";
import { PAGE_LIMIT } from "./usePagedList";

const button = "flex items-center gap-1 px-3 py-1 rounded border border-gray-300 hover:bg-gray-100 disabled:opacity-40";

export default function Pagination({ page, total, onPage }: { page: number; total: number; onPage: (page: string) => void }) {
  const pages = Math.ceil(total / PAGE_LIMIT);
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between mt-4 text-sm text-gray-600">
      <span>Page {page} of {pages}</span>
      <div className="flex gap-2">
        <button disabled={page <= 1} onClick={() => onPage(String(page - 1))} className={button}><ChevronLeft size={14} /> Prev</button>
        <button disabled={page >= pages} onClick={() => onPage(String(page + 1))} className={button}>Next <ChevronRight size={14} /></button>
      </div>
    </div>
  );
}
