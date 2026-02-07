import { useEffect, useMemo, useState } from "react";
import { createUser, listUsers, setUserActive } from "../api/usersApi";
import TopNav from "../components/TopNav";
import Card from "../components/Card";
import Button from "../components/Button";
import Badge from "../components/Badge";
import toast from "react-hot-toast";

export default function Admin() {
  const [users, setUsers] = useState<
    { id: string; username: string; is_admin: boolean; is_active: boolean }[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const adminActiveCount = useMemo(
    () => users.filter((user) => user.is_admin && user.is_active).length,
    [users]
  );

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const data = await listUsers();
      setUsers(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Errore caricamento utenti";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreateUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast.error("Inserisci username e password.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createUser(username, password, isAdmin);
      setUsername("");
      setPassword("");
      setIsAdmin(false);
      toast.success("Utente creato");
      await loadUsers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Errore creazione utente";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (userId: string, nextActive: boolean) => {
    const current = users.find((user) => user.id === userId);
    if (!current) return;

    if (current.is_admin && current.is_active && !nextActive && adminActiveCount <= 1) {
      toast.error("Non puoi disattivare l'ultimo admin.");
      return;
    }

    try {
      await setUserActive(userId, nextActive);
      toast.success("Utente aggiornato");
      await loadUsers();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Errore aggiornamento utente";
      toast.error(message);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav />
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <h1 className="text-2xl font-semibold">Admin</h1>
        <p className="mt-2 text-sm text-slate-600">Gestione utenti</p>

        <Card className="mt-8 p-6">
          <h2 className="text-lg font-semibold">Crea utente</h2>
          <form className="mt-4 grid gap-4 md:grid-cols-3" onSubmit={handleCreateUser}>
            <label className="block text-sm md:col-span-1">
              Username
              <input
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label className="block text-sm md:col-span-1">
              Password
              <input
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <div className="flex items-end gap-3 md:col-span-1">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={isAdmin}
                  onChange={(event) => setIsAdmin(event.target.checked)}
                />
                Admin
              </label>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Creazione..." : "Crea"}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="mt-8 p-6">
          <h2 className="text-lg font-semibold">Utenti</h2>
          {isLoading ? (
            <div className="mt-4 space-y-2">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-6 w-full animate-pulse rounded bg-slate-100" />
              ))}
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2">Username</th>
                    <th className="py-2 text-center">Admin</th>
                    <th className="py-2 text-center">Attivo</th>
                    <th className="py-2 text-center">Azioni</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className="border-b border-slate-100">
                      <td className="py-2 font-medium text-slate-900">{user.username}</td>
                      <td className="py-2 text-center">
                        {user.is_admin ? <Badge>Admin</Badge> : "-"}
                      </td>
                      <td className="py-2 text-center">
                        {user.is_active ? "Attivo" : "Disattivo"}
                      </td>
                      <td className="py-2 text-center">
                        <Button
                          variant="secondary"
                          type="button"
                          onClick={() => handleToggleActive(user.id, !user.is_active)}
                        >
                          {user.is_active ? "Disattiva" : "Attiva"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}
