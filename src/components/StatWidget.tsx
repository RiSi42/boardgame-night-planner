import { type ReactNode } from "react";

type StatWidgetProps = {
  title: string;
  children: ReactNode;
  className?: string;
};

export default function StatWidget({ title, children, className = "" }: StatWidgetProps) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-white p-5 ${className}`}>
      <div className="text-sm text-slate-500">{title}</div>
      <div className="mt-3">{children}</div>
    </div>
  );
}
