import { useAuth } from "../lib/auth";

export default function Home() {
  const { session } = useAuth();

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Boardgame Night Planner</h1>
            <p className="mt-2 text-sm text-slate-600">Home page (vuota)</p>
          </div>
          <a
            href="/logout"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
          >
            Logout
          </a>
        </div>

        {session && (
          <div className="mt-6 rounded-2xl bg-white p-4 text-sm text-slate-600 shadow-sm">
            <div>Utente: {session.username}</div>
            <div>Admin: {session.isAdmin ? "Sì" : "No"}</div>
          </div>
        )}
      </div>
    </main>
  );
}
