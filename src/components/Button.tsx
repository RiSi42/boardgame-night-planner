import { type ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
};

export default function Button({
  className = "",
  variant = "primary",
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
  const variants: Record<typeof variant, string> = {
    primary: "bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-400",
    secondary: "border border-slate-200 text-slate-700 hover:bg-slate-100",
    ghost: "text-slate-600 hover:text-slate-900 hover:bg-slate-100",
  };

  return (
    <button
      className={`${base} ${variants[variant]} disabled:cursor-not-allowed ${className}`}
      {...props}
    />
  );
}
