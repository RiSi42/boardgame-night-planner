export type AuthSession = {
  userId: string;
  username: string;
  isAdmin: boolean;
  isActive: boolean;
  expiresAt: string; // ISO
};

export type AuthContextValue = {
  session: AuthSession | null;
  isLoading: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => void;
};
