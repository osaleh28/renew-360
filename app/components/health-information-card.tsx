import type { ReactNode } from "react";

export function HealthInformationField({
  label,
  required = false,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-2.5 text-sm font-medium text-navy">
      <span>{label} <span className="font-normal">({required ? "required" : "optional"})</span></span>
      {children}
    </label>
  );
}

export function HealthInformationCard({
  id,
  title,
  children,
  footer,
}: {
  id?: string;
  title: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <article id={id} className="min-w-0 rounded-xl border border-slate-200 border-t-2 border-t-teal-600 bg-surface p-5 shadow-sm">
      <h3 className="text-base font-semibold text-navy">{title}</h3>
      {children ?? (
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          No information added yet
        </p>
      )}
      {footer}
    </article>
  );
}
