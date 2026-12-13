"use client";

import Link from "next/link";
import { useState } from "react";
import { createPasswordAccount, maxNameLength, minPasswordLength, validateSignUp, type SignUpErrors, type SignUpFields } from "./accounts";
import { AuthLayout, fieldClass, GoogleSignIn, OrDivider, primaryButtonClass, useSignInTransition } from "./auth-ui";
import { saveAccounts, startSession, useAuth } from "./use-auth";

const fields: { name: keyof SignUpFields; label: string; type: string; autoComplete: string; hint?: string }[] = [
  { name: "firstName", label: "First name", type: "text", autoComplete: "given-name" },
  { name: "lastName", label: "Last name", type: "text", autoComplete: "family-name" },
  { name: "email", label: "Email address", type: "email", autoComplete: "email" },
  { name: "password", label: "Password", type: "password", autoComplete: "new-password", hint: `At least ${minPasswordLength} characters.` },
  { name: "confirmPassword", label: "Confirm password", type: "password", autoComplete: "new-password" },
];

export function SignUpForm() {
  const { accounts } = useAuth();
  const { begin, overlay } = useSignInTransition();
  const [values, setValues] = useState<SignUpFields>({ firstName: "", lastName: "", email: "", password: "", confirmPassword: "" });
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  return (
    <>
      <AuthLayout title="Create your account">
        <div className="mt-5">
          <GoogleSignIn onSignedIn={begin} />
        </div>
        <OrDivider />
        <form noValidate className="space-y-4" onSubmit={async (event) => {
          event.preventDefault();
          const found = validateSignUp(values, accounts);
          setErrors(found);
          if (Object.keys(found).length) {
            document.getElementById(`signup-${Object.keys(found)[0]}`)?.focus();
            return;
          }
          setSaving(true);
          try {
            const account = await createPasswordAccount(values, Date.now(), accounts);
            saveAccounts([...accounts, account]);
            startSession(account);
            setFormError("");
            begin();
          } catch {
            setFormError("Could not create your account in this browser.");
            setSaving(false);
          }
        }}>
          {fields.map(({ name, label, type, autoComplete, hint }) => {
            const id = `signup-${name}`;
            const described = [hint && `${id}-hint`, errors[name] && `${id}-error`].filter(Boolean).join(" ") || undefined;
            return (
              <div key={name}>
                <label htmlFor={id} className="text-sm font-semibold text-navy">{label}</label>
                <input id={id} type={type} autoComplete={autoComplete} value={values[name]} aria-invalid={errors[name] ? true : undefined}
                  aria-describedby={described} className={fieldClass}
                  {...(type === "text" && { maxLength: maxNameLength })}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    setValues((current) => ({ ...current, [name]: value }));
                    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
                  }} />
                {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-600">{hint}</p>}
                {errors[name] && <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-rose-800">{errors[name]}</p>}
              </div>
            );
          })}
          {formError && <p role="alert" className="text-sm font-semibold text-rose-800">{formError}</p>}
          <button type="submit" disabled={saving} className={primaryButtonClass}>{saving ? "Creating account…" : "Sign up"}</button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-700">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950">Log in</Link>
        </p>
      </AuthLayout>
      {overlay}
    </>
  );
}
