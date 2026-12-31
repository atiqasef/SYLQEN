"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { AuthAlert } from "@/components/auth/auth-form-message";
import { FacebookButton } from "@/components/auth/facebook-button";
import { GoogleButton } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient } from "@/lib/auth-client";

const PASSWORD_HINT =
  "Use at least 8 characters. Prefer a mix of letters, numbers, and symbols.";

type RegisterFormProps = {
  googleEnabled: boolean;
  facebookEnabled: boolean;
};

export function RegisterForm({
  googleEnabled,
  facebookEnabled,
}: RegisterFormProps) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [googlePending, setGooglePending] = React.useState(false);
  const [facebookPending, setFacebookPending] = React.useState(false);
  const busy = pending || googlePending || facebookPending;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);

    try {
      const result = await authClient.signUp.email({
        name,
        email,
        password,
        callbackURL: "/",
      });

      if (result.error) {
        const code =
          "code" in result.error && typeof result.error.code === "string"
            ? result.error.code
            : null;
        const details = [result.error.message, code ? `(${code})` : null]
          .filter(Boolean)
          .join(" ");
        setError(details || "Unable to create your account.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch (error) {
      setError(
        error instanceof Error && error.message
          ? error.message
          : "Unable to create your account.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      {googleEnabled || facebookEnabled ? (
        <>
          <div className="space-y-3">
            <GoogleButton
              enabled={googleEnabled}
              label="Continue with Google"
              callbackURL="/"
              disabled={pending || facebookPending}
              onBusyChange={(next) => {
                setGooglePending(next);
                if (next) {
                  setError(null);
                }
              }}
              onError={setError}
            />
            <FacebookButton
              enabled={facebookEnabled}
              label="Continue with Facebook"
              callbackURL="/"
              disabled={pending || googlePending}
              onBusyChange={(next) => {
                setFacebookPending(next);
                if (next) {
                  setError(null);
                }
              }}
              onError={setError}
            />
          </div>

          <div className="text-muted-foreground flex items-center gap-3 text-xs">
            <div className="bg-border h-px flex-1" aria-hidden="true" />
            <span>or continue with email</span>
            <div className="bg-border h-px flex-1" aria-hidden="true" />
          </div>
        </>
      ) : null}

      <form
        className="space-y-4"
        onSubmit={onSubmit}
        noValidate
        aria-busy={pending}
      >
        <div className="space-y-2">
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ada Lovelace"
            disabled={busy}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            disabled={busy}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Create a password"
            toggleLabelShow="Show password"
            toggleLabelHide="Hide password"
            disabled={busy}
            aria-describedby="password-hint"
            aria-invalid={
              error?.toLowerCase().includes("password") || undefined
            }
          />
          <p
            id="password-hint"
            className="text-muted-foreground text-xs leading-5"
          >
            {PASSWORD_HINT}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Repeat your password"
            toggleLabelShow="Show confirm password"
            toggleLabelHide="Hide confirm password"
            disabled={busy}
            aria-invalid={error?.toLowerCase().includes("match") || undefined}
          />
        </div>

        {error ? <AuthAlert>{error}</AuthAlert> : null}

        <Button type="submit" className="w-full" disabled={busy}>
          {pending ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="text-muted-foreground text-center text-sm">
        Already have an account?{" "}
        <Link
          href="/login"
          className="text-primary transition-ui font-medium underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
