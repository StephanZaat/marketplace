import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api, { ListingDetail } from "../api";
import ListingForm from "../components/listing-form/ListingForm";
import LoadError from "../components/LoadError";
import { useAuth } from "../contexts/AuthContext";
import { useLang } from "../contexts/LanguageContext";
import { useCategoryTreeState } from "../hooks/useCategoryTree";
import { apiStatus } from "../lib/apiError";

/** Post a new ad, or edit one of your own. */
export default function CreateListing() {
  const { id } = useParams<{ id?: string }>();
  const { user } = useAuth();
  const { t } = useLang();
  const { tree, failed: treeFailed, reload: reloadTree } = useCategoryTreeState();
  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [problem, setProblem] = useState<"missing" | "failed" | null>(null);

  const load = useCallback(() => {
    if (!id) return;
    setProblem(null);
    api.get<ListingDetail>(`/listings/${id}?no_track=true`).then(
      (r) => { if (r.data.seller_id === user?.id) setListing(r.data); else setProblem("missing"); },
      (err) => setProblem(apiStatus(err) === 404 ? "missing" : "failed")
    );
  }, [id, user?.id]);
  useEffect(load, [load]);

  const content = () => {
    if (problem === "missing") return <p className="py-16 text-center text-gray-500">{t.adNotFound}</p>;
    if (problem === "failed") return <LoadError onRetry={load} />;
    if (treeFailed) return <LoadError onRetry={reloadTree} />;
    if (!tree.length || (id && !listing)) return <p className="py-16 text-center text-gray-400">{t.loading}</p>;
    return <ListingForm tree={tree} listing={listing} />;
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">{id ? t.editListing2 : t.createListing}</h1>
      {content()}
    </div>
  );
}
