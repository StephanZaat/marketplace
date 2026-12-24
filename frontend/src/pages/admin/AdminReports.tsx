import { Link } from "react-router-dom";
import { ExternalLink, Trash2, ShieldX } from "lucide-react";
import AdminLayout from "../../components/AdminLayout";
import adminApi from "../../adminApi";
import { STATUS_BADGE } from "./adminStyles";
import Pagination from "./Pagination";
import { runAction } from "./runAction";
import { usePagedList } from "./usePagedList";

interface ReportedListing {
  id: string;
  title: string;
  status: string;
  images: string[];
}

interface AdminReport {
  id: number;
  reason: string;
  details: string | null;
  created_at: string;
  listing: ReportedListing | null;
  reporter_name: string | null;
}

export default function AdminReports() {
  const { items, setItems, total, setTotal, loading, page, setParam } = usePagedList<AdminReport>("/admin/reports");

  async function resolve(id: number, action: () => Promise<unknown>, done: string, failed: string) {
    if (await runAction(action, done, failed)) {
      setItems((prev) => prev.filter((r) => r.id !== id));
      setTotal((n) => n - 1);
    }
  }
  const dismiss = (id: number) =>
    resolve(id, () => adminApi.delete(`/admin/reports/${id}`), "Report dismissed", "Failed to dismiss report");
  const takeAction = (id: number) =>
    resolve(id, () => adminApi.post(`/admin/reports/${id}/action`), "Listing deactivated and report dismissed", "Failed to take action");

  return (
    <AdminLayout>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-extrabold text-gray-900">
            Reports
            {total > 0 && (
              <span className="ml-2 text-lg font-normal text-red-400">({total} pending)</span>
            )}
          </h1>
        </div>

        {loading ? (
          <p className="text-gray-400">Loading…</p>
        ) : items.length === 0 ? (
          <div className="card p-12 text-center text-gray-400">
            No pending reports
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((report) => (
              <div
                key={report.id}
                className="card p-4 flex gap-4"
              >
                {/* Listing thumbnail */}
                {report.listing?.images?.[0] ? (
                  <img
                    src={report.listing.images[0]}
                    alt=""
                    className="w-20 h-20 rounded-lg object-cover shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-lg bg-gray-100 shrink-0" />
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-gray-900 line-clamp-1">
                          {report.listing?.title ?? "Deleted listing"}
                        </span>
                        {report.listing && (
                          <span
                            className={`text-xs px-1.5 py-0.5 rounded-full ${
                              STATUS_BADGE[report.listing.status] ?? "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {report.listing.status}
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-gray-500 mt-1">
                        <span className="font-medium text-gray-700">{report.reason}</span>
                        {report.details && <span className="ml-2">— {report.details}</span>}
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        Reported by {report.reporter_name ?? "anonymous"} ·{" "}
                        {new Date(report.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {report.listing && (
                        <Link
                          to={`/listings/${report.listing.id}`}
                          target="_blank"
                          className="text-gray-400 hover:text-gray-700"
                          title="View listing"
                        >
                          <ExternalLink size={15} />
                        </Link>
                      )}
                      <button
                        onClick={() => dismiss(report.id)}
                        title="Dismiss report"
                        className="flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
                      >
                        <Trash2 size={13} />
                        Dismiss
                      </button>
                      {report.listing && report.listing.status !== "inactive" && (
                        <button
                          onClick={() => takeAction(report.id)}
                          title="Deactivate listing"
                          className="flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 transition-colors"
                        >
                          <ShieldX size={13} />
                          Deactivate
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <Pagination page={page} total={total} onPage={(p) => setParam("page", p)} />
      </AdminLayout>
  );
}
