import { KeyRound, Loader2, LogIn, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";

import { sendCode, verifyCode } from "../api/client";
import { loadCredentials, saveCredentials } from "../api/storage";
import type { Credentials } from "../types";

type Props = {
  onAuthenticated: () => void;
};

export default function Setup({ onAuthenticated }: Props) {
  const navigate = useNavigate();
  const [credentials, setCredentials] = useState<Credentials>(loadCredentials());
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [phoneCodeHash, setPhoneCodeHash] = useState<string>();
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update(field: keyof Credentials, value: string) {
    setCredentials((current) => ({ ...current, [field]: value }));
  }

  async function handleSendCode(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      saveCredentials(credentials);
      const result = await sendCode(credentials);
      setPhoneCodeHash(result.phone_code_hash);
      setStep("otp");
    } catch (err: any) {
      setError(err.response?.data?.detail ?? "לא הצלחנו לשלוח קוד");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      saveCredentials(credentials);
      await verifyCode(credentials, code, password, phoneCodeHash);
      onAuthenticated();
      navigate("/", { replace: true });
    } catch (err: any) {
      setError(err.response?.data?.detail ?? "לא הצלחנו לאמת את הכניסה");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main dir="rtl" className="relative flex min-h-screen items-center justify-center overflow-hidden bg-vault-cream px-4 py-8 text-vault-text">
      <div className="film-grain" />
      <div className="absolute inset-x-0 top-0 h-64 bg-[radial-gradient(circle_at_50%_0%,rgba(255,127,106,.18),transparent_50%)]" />
      <div className="absolute inset-x-0 bottom-0 h-64 bg-[radial-gradient(circle_at_50%_100%,rgba(35,199,193,.16),transparent_55%)]" />

      <section className="relative mx-auto grid w-full max-w-6xl items-center gap-8 px-4 py-8 lg:grid-cols-[1fr_520px] lg:gap-12 lg:px-8">
        <div className="max-w-2xl self-center text-center lg:text-right">
          <div className="mx-auto mb-6 inline-flex items-center gap-3 rounded-full border border-vault-border bg-white/75 px-4 py-2 text-sm font-semibold text-vault-muted shadow-sm lg:mx-0">
            <ShieldCheck className="h-4 w-4 text-vault-teal" />
            אזור הורים בלבד
          </div>
          <h1 className="font-display text-5xl font-black leading-none text-vault-text md:text-7xl">
            טלווולט
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-vault-muted lg:mx-0">
            מכניסים את פרטי החשבון של ההורה, בוחרים טלגרם, ומקבלים ספריית סרטים צבעונית ונוחה לילדים.
          </p>
        </div>

        <div className="bounce-in self-center rounded-[32px] border border-vault-border bg-vault-panel/96 p-6 shadow-[0_24px_60px_rgba(80,60,30,0.12)] lg:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-vault-coral text-white">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">הגדרת הורה בפרטי הכניסה</h2>
              <p className="text-sm text-vault-muted">
                פרטי הכניסה נשמרים במכשיר כדי שלא תצטרכו להיכנס שוב.
              </p>
            </div>
          </div>

          {error && <div className="mb-4 rounded-2xl border border-red-300 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

          {step === "credentials" ? (
            <form onSubmit={handleSendCode} className="space-y-4">
              <Field label="מזהה API">
                <input
                  value={credentials.apiId}
                  onChange={(event) => update("apiId", event.target.value)}
                  required
                  inputMode="numeric"
                  className="field text-right"
                />
              </Field>
              <Field label="מפתח API">
                <input
                  value={credentials.apiHash}
                  onChange={(event) => update("apiHash", event.target.value)}
                  required
                  className="field text-right"
                />
              </Field>
              <Field label="מספר טלפון">
                <input
                  value={credentials.phone}
                  onChange={(event) => update("phone", event.target.value)}
                  required
                  placeholder="+972501234567"
                  className="field text-right"
                />
              </Field>
              <button type="submit" disabled={loading} className="primary-button w-full">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                שליחת קוד
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              <Field label="קוד אימות">
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  required
                  inputMode="numeric"
                  className="field text-right"
                />
              </Field>
              <Field label="סיסמת אימות דו־שלבי">
                <input
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  type="password"
                  className="field text-right"
                />
              </Field>
              <button type="submit" disabled={loading} className="primary-button w-full">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                אימות
              </button>
              <button type="button" onClick={() => setStep("credentials")} className="secondary-button w-full">
                חזרה לפרטי הכניסה
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-semibold text-vault-muted">{label}</span>
      {children}
    </label>
  );
}
