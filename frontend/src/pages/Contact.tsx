import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, CheckCircle } from "lucide-react";
import toast from "react-hot-toast";
import api from "../api";
import { useAuth } from "../contexts/AuthContext";
import { useLang } from "../contexts/LanguageContext";
import { useFriendlyCaptcha } from "../hooks/useFriendlyCaptcha";
import { apiStatus } from "../lib/apiError";

export default function Contact() {
  const { user } = useAuth();
  const { t } = useLang();
  const subjects = [t.subjectQuestion, t.subjectProblem, t.subjectAccount, t.subjectSafety, t.subjectOther];
  const [form, setForm] = useState({
    name: user?.full_name ?? "",
    email: user?.email ?? "",
    subject: subjects[0],
    message: "",
  });
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const { containerRef: captchaRef, takeResponse, waiting } = useFriendlyCaptcha();

  // The session may be confirmed after this page opened
  useEffect(() => {
    if (user) setForm((prev) => ({ ...prev, name: prev.name || (user.full_name ?? ""), email: prev.email || user.email }));
  }, [user]);

  const set = (field: string) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/contact", { ...form, frc_captcha_response: await takeResponse() });
      setDone(true);
    } catch (err) {
      const status = apiStatus(err);
      toast.error(!status ? t.noConnection : status === 400 ? t.captchaFailed : status === 429 ? t.otpTooManyRequests : t.contactFailed);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="mb-6">
        <Link to="/" className="text-sm text-ocean-600 hover:underline">← {t.backToHome}</Link>
      </div>

      <div className="card p-8">
        {done ? (
          <div className="text-center py-6">
            <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-gray-900 mb-2">{t.messageSent}</h1>
            <p className="text-gray-500 text-sm mb-6">{t.messageSentSub}</p>
            <Link to="/" className="btn-primary">{t.backToHome}</Link>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-ocean-100 text-ocean-600 flex items-center justify-center">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">{t.contactTitle}</h1>
                <p className="text-sm text-gray-500">{t.contactSub}</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-sm font-medium text-gray-700 mb-1">{t.name} *</label>
                  <input
                    id="contact-name"
                    maxLength={100}
                    type="text"
                    value={form.name}
                    onChange={set("name")}
                    required
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-sm font-medium text-gray-700 mb-1">{t.email} *</label>
                  <input
                    id="contact-email"
                    type="email"
                    value={form.email}
                    onChange={set("email")}
                    required
                    className="input"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="contact-subject" className="block text-sm font-medium text-gray-700 mb-1">{t.subject} *</label>
                <select id="contact-subject" value={form.subject} onChange={set("subject")} className="input">
                  {subjects.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="contact-message" className="block text-sm font-medium text-gray-700 mb-1">{t.message} *</label>
                <textarea
                  id="contact-message"
                  value={form.message}
                  onChange={set("message")}
                  required
                  rows={5}
                  className="input resize-none"
                  placeholder={t.contactPlaceholder}
                  maxLength={5000}
                />
              </div>
              <div ref={captchaRef} className="frc-captcha" />
              {waiting && <p role="status" className="text-sm text-gray-500">{t.captchaWaiting}</p>}
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? t.sending : t.sendMessage}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
