import { Link } from "react-router-dom";
import { useLang } from "../../contexts/LanguageContext";
import SEO from "../SEO";

export default function AdNotFound() {
  const { t } = useLang();
  return (
    <div className="max-w-md mx-auto px-4 py-20 text-center">
      <SEO title={t.adGone} />
      <h1 className="text-xl font-bold text-gray-900 mb-2">{t.adGone}</h1>
      <p className="text-gray-500 mb-6">{t.adGoneHint}</p>
      <Link to="/listings" className="btn-primary">{t.browseListings}</Link>
    </div>
  );
}
