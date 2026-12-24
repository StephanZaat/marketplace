import type { ListingStatus } from "../api";
import { useLang } from "../contexts/LanguageContext";

const COLOURS: Record<ListingStatus, string> = {
  active: "bg-ocean-50 text-ocean-700",
  sold: "bg-green-100 text-green-700",
  reserved: "bg-amber-100 text-amber-700",
  expired: "bg-red-100 text-red-700",
  pending: "bg-sky-100 text-sky-700",
  inactive: "bg-gray-100 text-gray-600",
};

export default function StatusBadge({ status, className = "px-3 py-1 text-sm font-semibold" }: { status: ListingStatus; className?: string }) {
  const { t } = useLang();
  const labels: Record<ListingStatus, string> = {
    active: t.statusAvailable, sold: t.statusSold, reserved: t.statusReserved,
    expired: t.statusExpired, pending: t.statusPending, inactive: t.statusInactive,
  };
  return <span className={`inline-block rounded-full ${COLOURS[status]} ${className}`}>{labels[status]}</span>;
}
