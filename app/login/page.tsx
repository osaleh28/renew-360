import type { Metadata } from "next";
import { LoginForm } from "../auth/login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return <LoginForm />;
}
