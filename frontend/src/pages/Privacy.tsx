import { Link } from "react-router-dom";
import SEO from "../components/SEO";
import { useLang } from "../contexts/LanguageContext";
import { PRIVACY } from "../i18n/privacy";

export default function Privacy() {
  const { lang, t } = useLang();
  const { intro, sections } = PRIVACY[lang];
  return (
    <div className="max-w-2xl mx-auto px-4 py-12">
      <SEO title={t.privacy} description={intro} />
      <h1 className="text-3xl font-extrabold text-gray-900 mb-4">{t.privacy}</h1>
      <p className="text-gray-600 mb-8">{intro}</p>
      {sections.map(({ title, points }) => (
        <section key={title} className="mb-8">
          <h2 className="text-lg font-bold text-gray-900 mb-2">{title}</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-gray-600">
            {points.map((point) => <li key={point}>{point}</li>)}
          </ul>
        </section>
      ))}
      <Link to="/contact" className="btn-primary">{t.contactUs}</Link>
    </div>
  );
}
