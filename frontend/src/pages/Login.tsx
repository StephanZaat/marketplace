import { useState, useRef, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import FofotiLogo from "../components/FofotiLogo";
import toast from "react-hot-toast";
import api from "../api";
import { useAuth } from "../contexts/AuthContext";
import { useLang } from "../contexts/LanguageContext";
import { useFriendlyCaptcha } from "../hooks/useFriendlyCaptcha";
import { apiStatus } from "../lib/apiError";
import { safeNext } from "../lib/loginRedirect";

type Step = "email" | "otp";

export default function Login() {
  const { user, login } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [code, setCode] = useState("");
  const [isNewUser, setIsNewUser] = useState(false);
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const { containerRef: captchaRef, takeResponse, waiting } = useFriendlyCaptcha();

  // Just logged in, or already was
  useEffect(() => {
    if (user) navigate(safeNext(searchParams.get("next")) ?? `/profile/${user.id}`, { replace: true });
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (step === "otp") (isNewUser ? nameRef : codeRef).current?.focus();
  }, [step, isNewUser]);

  const showError = (err: unknown, messages: Record<number, string>) => {
    const status = apiStatus(err);
    toast.error(!status ? t.noConnection : messages[status] ?? t.otpErrorGeneric);
  };

  const sendCode = async () => {
    setLoading(true);
    try {
      const res = await api.post<{ otp_token: string; is_new_user: boolean }>("/auth/otp-send", {
        email,
        frc_captcha_response: await takeResponse(),
      });
      setOtpToken(res.data.otp_token);
      setIsNewUser(res.data.is_new_user);
      setStep("otp");
      setCode("");
      toast.success(t.otpSent);
    } catch (err) {
      showError(err, { 400: t.captchaFailed, 403: t.addressRefused, 429: t.otpTooManyRequests });
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (value: string) => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string }>("/auth/otp-verify", {
        email,
        code: value,
        otp_token: otpToken,
        full_name: isNewUser ? fullName.trim() : undefined,
      });
      login(res.data.access_token);
    } catch (err) {
      showError(err, { 401: t.otpInvalidCode, 403: t.addressRefused, 429: t.otpTooManyRequests });
      if (apiStatus(err) === 401) setCode("");
      setLoading(false);
    }
  };

  const handleCodeChange = (val: string) => {
    const cleaned = val.replace(/\D/g, "").slice(0, 6);
    setCode(cleaned);
    // New users first tell us their name: other people see it with their ads.
    if (cleaned.length === 6 && (!isNewUser || fullName.trim())) verifyCode(cleaned);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-ocean-50 to-ocean-100 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2">
            <FofotiLogo className="w-10 h-10 text-ocean-600" />
            <span className="text-2xl font-bold text-ocean-700">Marketplace<span className="text-sand-500">.aw</span></span>
          </Link>
        </div>

        <div className="card p-8">
          <h1 className="text-xl font-bold text-gray-900 mb-2">{t.signInTitle}</h1>

          {step === "email" ? (
            <>
              <p className="text-sm text-gray-500 mb-6">{t.enterEmail}</p>
              <form onSubmit={(e) => { e.preventDefault(); sendCode(); }} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-sm font-medium text-gray-700 mb-1">{t.email}</label>
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoFocus
                    autoComplete="email"
                    className="input"
                  />
                </div>
                <button type="submit" disabled={loading} className="btn-primary w-full">
                  {loading ? t.codeSending : t.continueBtn}
                </button>
              </form>
            </>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); verifyCode(code); }} className="space-y-4 mt-4">
              <p className="text-sm text-gray-500">{t.codeSentTo} <strong>{email}</strong></p>

              {isNewUser && (
                <div>
                  <label htmlFor="login-name" className="block text-sm font-medium text-gray-700 mb-1">{t.fullName}</label>
                  <input
                    id="login-name"
                    ref={nameRef}
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    maxLength={100}
                    autoComplete="name"
                    className="input"
                  />
                  <p className="text-xs text-gray-400 mt-1">{t.nameIsPublic}</p>
                </div>
              )}

              <div>
                <label htmlFor="login-code" className="block text-sm font-medium text-gray-700 mb-1">{t.codeLabel}</label>
                <input
                  id="login-code"
                  ref={codeRef}
                  type="text"
                  inputMode="numeric"
                  value={code}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  placeholder={t.otpPlaceholder}
                  required
                  minLength={6}
                  maxLength={6}
                  className="input text-center text-2xl font-mono tracking-[0.3em]"
                  readOnly={loading}
                  autoComplete="one-time-code"
                />
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? t.verifying : t.logInBtn}
              </button>

              <div className="flex justify-between text-sm">
                <button type="button" onClick={() => { setStep("email"); setCode(""); }} className="text-ocean-600 hover:underline">
                  {t.changeEmail}
                </button>
                <button type="button" onClick={sendCode} disabled={loading} className="text-ocean-600 hover:underline disabled:opacity-50">
                  {t.resendCode}
                </button>
              </div>
            </form>
          )}

          {/* Outside both steps: sending the code again needs a new captcha */}
          <div ref={captchaRef} className="frc-captcha mt-4" />
          {waiting && <p role="status" className="mt-2 text-sm text-gray-500">{t.captchaWaiting}</p>}
          <p className="mt-6 text-xs text-gray-400 text-center">
            {t.privacyNote} <Link to="/privacy" className="text-ocean-600 hover:underline">{t.privacy}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
