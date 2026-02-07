import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";

export default function TopNav() {
  const { session } = useAuth();

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div className="text-sm font-semibold text-slate-900">Boardgame Night</div>
        <nav className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
          <Link to="/dashboard" className="transition hover:text-slate-900">
            Dashboard
          </Link>
          {session?.isAdmin && (
            <Link to="/admin" className="transition hover:text-slate-900">
              Admin
            </Link>
          )}
          {session && (
            <span className="text-xs text-slate-500">{session.username}</span>
          )}
          <Link
            to="/logout"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Logout
          </Link>
        </nav>
      </div>
    </header>
  );
}
