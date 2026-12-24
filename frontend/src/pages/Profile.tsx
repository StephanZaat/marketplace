import { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Bell, CheckCircle, Clock, Heart, LayoutGrid } from "lucide-react";
import toast from "react-hot-toast";
import api, { Listing, ListingStatus, PendingRating, User, UserRatingStats } from "../api";
import LoadError from "../components/LoadError";
import AdGrid from "../components/profile/AdGrid";
import AlertsTab from "../components/profile/AlertsTab";
import ProfileHeader from "../components/profile/ProfileHeader";
import RatingModal from "../components/RatingModal";
import { useAuth } from "../contexts/AuthContext";
import { useFavorites } from "../contexts/FavoritesContext";
import { useLang } from "../contexts/LanguageContext";
import { useCategoryAlerts } from "../hooks/useCategoryAlerts";
import { apiStatus } from "../lib/apiError";

type Tab = "listings" | "sold" | "expired" | "favorites" | "alerts";
interface Ads { live: Listing[]; sold: Listing[]; expired: Listing[] }

const adsOf = (sellerId: string, status?: ListingStatus) =>
  api.get<Listing[]>("/listings", { params: { seller_id: sellerId, status, limit: 100 } }).then((r) => r.data);

async function loadAds(userId: string, isMe: boolean): Promise<Ads> {
  if (!isMe) return { live: await adsOf(userId), sold: [], expired: [] };
  const [live, sold, expired, pending] = await Promise.all([
    adsOf(userId), adsOf(userId, "sold"), adsOf(userId, "expired"), adsOf(userId, "pending"),
  ]);
  // The owner sees ads waiting for review next to the live ones
  return { live: [...pending, ...live], sold, expired };
}

export default function Profile() {
  const { userId = "" } = useParams<{ userId: string }>();
  const { user: me, loading: checkingLogin } = useAuth();
  const { t } = useLang();
  const { favoriteIds } = useFavorites();
  const isMe = me?.id === userId;

  const [profile, setProfile] = useState<User | null>(null);
  const [ads, setAds] = useState<Ads | null>(null);
  const [problem, setProblem] = useState<"missing" | "failed" | null>(null);
  const [ratings, setRatings] = useState<UserRatingStats | null>(null);
  const [toRate, setToRate] = useState<PendingRating[]>([]);
  const [tab, setTab] = useState<Tab>("listings");
  const alerts = useCategoryAlerts(isMe);

  const load = useCallback(() => {
    if (checkingLogin) return; // your own page shows more, so first know who is looking
    setProblem(null);
    Promise.all([api.get<User>(`/users/${userId}`), loadAds(userId, isMe)]).then(
      ([user, userAds]) => { setProfile(user.data); setAds(userAds); },
      (err) => setProblem(apiStatus(err) === 404 ? "missing" : "failed")
    );
    api.get<UserRatingStats>(`/ratings/user/${userId}`).then((r) => setRatings(r.data), () => {});
    if (isMe) api.get<PendingRating[]>("/ratings/pending").then((r) => setToRate(r.data), () => {});
  }, [userId, isMe, checkingLogin]);
  useEffect(load, [load]);

  if (problem === "missing") return <p className="px-4 py-20 text-center text-gray-500">{t.userNotFound}</p>;
  if (problem) return <LoadError onRetry={load} />;
  if (!profile || !ads) return <Placeholder />;

  /** Put a sold or expired ad back up for sale. */
  const relist = (from: "sold" | "expired", request: (ad: Listing) => Promise<unknown>) => async (ad: Listing) => {
    await request(ad);
    setAds((prev) => prev && {
      ...prev,
      [from]: prev[from].filter((x) => x.id !== ad.id),
      live: [{ ...ad, status: "active" }, ...prev.live],
    });
    toast.success(t.listingRelisted);
  };

  const tabs = [
    { id: "listings", label: t.listings, icon: LayoutGrid, count: ads.live.length },
    ...(isMe ? [
      { id: "sold", label: t.sold, icon: CheckCircle, count: ads.sold.length },
      { id: "expired", label: t.statusExpired, icon: Clock, count: ads.expired.length },
      { id: "favorites", label: t.favorites, icon: Heart, count: favoriteIds.size },
      { id: "alerts", label: t.alerts, icon: Bell, count: alerts.selected?.size ?? 0 },
    ] as const : []),
  ] as const;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {toRate[0] && (
        <RatingModal
          key={toRate[0].conversation_id}
          pending={toRate[0]}
          onDismiss={() => setToRate((prev) => prev.slice(1))}
          onSubmitted={() => setToRate((prev) => prev.slice(1))}
        />
      )}
      <ProfileHeader profile={profile} isMe={isMe} ratings={ratings} />

      <div role="tablist" className="flex border-b border-gray-200 mb-6">
        {tabs.map(({ id, label, icon: Icon, count }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-label={`${label} (${count})`}
            onClick={() => setTab(id)}
            className={`flex-1 sm:flex-none px-3 sm:px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px flex items-center justify-center gap-1.5 ${
              tab === id ? "border-ocean-600 text-ocean-600" : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden />
            <span className="hidden sm:inline">{label}</span>
            {id === "expired" && count > 0
              ? <span className="text-xs bg-red-100 text-red-600 rounded-full px-1.5 py-0.5">{count}</span>
              : <span className="text-xs text-gray-500">({count})</span>}
          </button>
        ))}
      </div>

      {/* On phones the tabs are only icons: say which one is open */}
      {tabs.length > 1 && <h2 className="sm:hidden font-semibold text-gray-900 mb-3">{tabs.find((x) => x.id === tab)?.label}</h2>}

      {tab === "listings" && (
        <AdGrid ads={ads.live} empty={<>
          <p>{t.noListings}</p>
          {isMe && <Link to="/listings/new" className="btn-primary mt-4 inline-flex">{t.listFirstItem}</Link>}
        </>} />
      )}
      {tab === "sold" && (
        <AdGrid ads={ads.sold} empty={t.noSoldItems} emptyIcon={CheckCircle}
          action={{ label: t.relist, run: relist("sold", (ad) => api.patch(`/listings/${ad.id}`, { status: "active" })) }} />
      )}
      {tab === "expired" && (
        <>
          {ads.expired.length > 0 && <p className="text-sm text-gray-500 mb-3">{t.expiredTabHint}</p>}
          <AdGrid ads={ads.expired} empty={t.noExpiredListings} emptyIcon={Clock}
            action={{ label: t.renewListing, run: relist("expired", (ad) => api.post(`/listings/${ad.id}/renew`)) }} />
        </>
      )}
      {tab === "favorites" && <FavoritesTab />}
      {tab === "alerts" && <AlertsTab alerts={alerts} />}
    </div>
  );
}

function FavoritesTab() {
  const { t } = useLang();
  const [ads, setAds] = useState<Listing[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    api.get<Listing[]>("/favorites").then((r) => setAds(r.data), () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) return <LoadError onRetry={load} />;
  if (!ads) return <p className="py-10 text-center text-gray-400">{t.loading}</p>;
  return <AdGrid ads={ads} emptyIcon={Heart} empty={<><p>{t.noFavorites}</p><p className="text-sm mt-1">{t.heartToSave}</p></>} />;
}

function Placeholder() {
  const { t } = useLang();
  return (
    <div role="status" aria-label={t.loading} className="max-w-5xl mx-auto px-4 py-12 animate-pulse flex items-center gap-4">
      <div className="w-20 h-20 rounded-full bg-gray-200" />
      <div className="space-y-2">
        <div className="h-6 w-40 bg-gray-200 rounded" />
        <div className="h-4 w-24 bg-gray-100 rounded" />
      </div>
    </div>
  );
}
