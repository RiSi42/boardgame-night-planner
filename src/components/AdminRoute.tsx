import { Navigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

export default function AdminRoute({ children }: { children: JSX.Element }) {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-700">
        <div className="mx-auto w-full max-w-5xl px-6 py-10">Caricamento...</div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (!session.isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
