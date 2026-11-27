"use client";

import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { ApiError, signIn, signUp } from "@/lib/account/session";

const INPUT =
  "mt-1.5 w-full rounded-lg border border-white/15 bg-bay-floor px-3 py-2.5 font-body text-[15px] text-chalk outline-none transition-colors placeholder:text-chalk/30 focus:border-hazard/70";

function explain(error: unknown, mode: "in" | "up"): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Try again.";
  if (error.code === "INVALID_CREDENTIALS") return "That email and password don't match.";
  if (error.code === "EMAIL_TAKEN") return "There's already an account with that email. Sign in instead.";
  if (error.status === 429) return "Too many attempts. Wait a minute and try again.";
  if (error.status === 400 && mode === "up") return "Check your details: a valid email, and a password of at least 10 characters.";
  return error.message;
}

/** Sign in or create an account. Calls `onDone` once the session is open. */
export function AuthForm({ onDone, initialMode = "in", intro }: { onDone?: () => void; initialMode?: "in" | "up"; intro?: string }) {
  const [mode, setMode] = useState<"in" | "up">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "in") await signIn(email.trim(), password);
      else await signUp(email.trim(), password, name.trim() || undefined);
      onDone?.();
    } catch (caught) {
      setError(explain(caught, mode));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col">
      <div className="flex rounded-full border border-white/15 p-1" role="tablist" aria-label="Account">
        {(["in", "up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`flex-1 rounded-full px-4 py-2 font-display text-[14px] font-medium transition-colors ${
              mode === m ? "bg-chalk text-bay-floor" : "text-chalk/70 hover:text-chalk"
            }`}
          >
            {m === "in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>
      {intro ? <p className="mt-4 font-body text-sm leading-6 text-chalk/65">{intro}</p> : null}

      {mode === "up" ? (
        <label className="mt-5 font-body text-[13px] text-chalk/75" htmlFor={`${id}-name`}>
          Name <span className="text-chalk/40">(optional)</span>
          <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} className={INPUT} />
        </label>
      ) : null}
      <label className="mt-5 font-body text-[13px] text-chalk/75" htmlFor={`${id}-email`}>
        Email
        <input
          id={`${id}-email`}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
          placeholder="you@company.com"
          className={INPUT}
        />
      </label>
      <label className="mt-4 font-body text-[13px] text-chalk/75" htmlFor={`${id}-password`}>
        Password
        <input
          id={`${id}-password`}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === "in" ? "current-password" : "new-password"}
          required
          minLength={mode === "up" ? 10 : undefined}
          className={INPUT}
        />
        {mode === "up" ? <span className="mt-1 block text-[12px] text-chalk/45">At least 10 characters.</span> : null}
      </label>

      {error ? (
        <p role="alert" className="mt-4 flex items-start gap-2 font-body text-sm text-flag">
          <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}

      <Button type="submit" className="mt-6" disabled={busy || !email || !password}>
        {busy ? "One moment…" : mode === "in" ? "Sign in" : "Create account"}
      </Button>
    </form>
  );
}

/**
 * The same form in a dialog, for actions that need an account (saving a design, publishing).
 * `onClose` means dismissed without signing in; `onDone` means signed in, and should close it.
 */
export function AuthModal({ open, onClose, onDone, intro }: { open: boolean; onClose: () => void; onDone: () => void; intro?: string }) {
  return (
    <Modal open={open} onClose={onClose} title="Your Ads Garage account" size="sm">
      <AuthForm intro={intro} onDone={onDone} />
    </Modal>
  );
}
