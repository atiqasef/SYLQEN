"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { AuthAlert } from "@/components/auth/auth-form-message";
import { FacebookButton } from "@/components/auth/facebook-button";
import { GoogleButton } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { authClient } from "@/lib/auth-client";
import { getSafeNextPath } from "@/lib/navigation/safe-next-path";
import { exploreDemoAction } from "@/server/auth/actions";

type LoginFormProps = {
  googleEnabled: boolean;
  facebookEnabled: boolean;
  demoEnabled: boolean;
};

export function LoginForm({
  googleEnabled,
  facebookEnabled,
  demoEnabled,
}: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [demoPending, setDemoPending] = React.useState(false);
  const [googlePending, setGooglePending] = React.useState(false);
  const [facebookPending, setFacebookPending] = React.useState(false);

  const busy = pending || demoPending || googlePending || facebookPending;
  const nextPath = getSafeNextPath(searchParams.get("next"));

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const result = await authClient.signIn.email({
      email,
      password,
      callbackURL: nextPath,
    });

    setPending(false);

    if (result.error) {
      setError(result.error.message || "Invalid email or password.");
      return;
    }

    router.push(nextPath);
    router.refresh();
  }

  async function onDemo() {
    setDemoPending(true);
    setError(null);
    const result = await exploreDemoAction();
    setDemoPending(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {googleEnabled || facebookEnabled ? (
        <>
          <div className="space-y-3">
            <GoogleButton
              enabled={googleEnabled}
              callbackURL={nextPath}
              disabled={pending || demoPending || facebookPending}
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
              callbackURL={nextPath}
              disabled={pending || demoPending || googlePending}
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
            aria-invalid={Boolean(error) || undefined}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-primary transition-ui text-xs font-medium underline-offset-4 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            disabled={busy}
            aria-invalid={Boolean(error) || undefined}
          />
        </div>

        {error ? <AuthAlert>{error}</AuthAlert> : null}

        <Button type="submit" className="w-full" disabled={busy}>
          {pending ? "Signing in…" : "Continue with email"}
        </Button>
      </form>

      <div className="border-border space-y-3 border-t pt-5">
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          disabled={!demoEnabled || busy}
          onClick={onDemo}
        >
          {demoPending ? "Opening demo…" : "Explore Demo"}
        </Button>
        <p className="text-muted-foreground text-center text-xs leading-5">
          Demo access is read-only and clearly marked.{" "}
          {demoEnabled
            ? "No personal data is used."
            : "Demo access is not available in this environment."}
        </p>
      </div>

      <p className="text-muted-foreground text-center text-sm">
        New to SYLQEN?{" "}
        <Link
          href="/register"
          className="text-primary transition-ui font-medium underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
