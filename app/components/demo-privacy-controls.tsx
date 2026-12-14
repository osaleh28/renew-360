"use client";

import { Fragment, type ReactNode } from "react";
import { useDemoResetVersion } from "./use-health-information-storage.ts";

export function DemoDataBoundary({ children }: { children: ReactNode }) {
  const resetVersion = useDemoResetVersion();
  return <Fragment key={resetVersion}>{children}</Fragment>;
}
