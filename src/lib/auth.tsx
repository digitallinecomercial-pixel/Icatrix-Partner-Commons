import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Enums, Tables } from "@/integrations/supabase/types";
import { getErrorMessage } from "@/lib/format";

export type Profile = Tables<"profiles">;
export type AppRole = Enums<"app_role">;

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  roles: AppRole[];
  consented: boolean;
  loading: boolean;
  isAdmin: boolean;
  hasRole: (...roles: AppRole[]) => boolean;
  refreshAccess: () => Promise<void>;
  recordConsent: (marketing: boolean) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
export const TERMS_VERSION = "2026-12-21";
export const PRIVACY_VERSION = "2026-12-21";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [consented, setConsented] = useState(false);
  const [loading, setLoading] = useState(true);
  const currentUserId = useRef<string | null>(null);

  const loadAccess = useCallback(async (userId: string) => {
    const [profileResult, rolesResult, consentResult] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase.from("consents").select("id").eq("user_id", userId).eq("terms_version", TERMS_VERSION).eq("privacy_version", PRIVACY_VERSION).maybeSingle(),
    ]);
    if (profileResult.error) console.error("Profile access error", profileResult.error.message);
    setProfile(profileResult.data ?? null);
    setRoles((rolesResult.data ?? []).map((item) => item.role));
    setConsented(Boolean(consentResult.data));
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    async function initialize() {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!active) return;
      const { data: userData } = sessionData.session
        ? await supabase.auth.getUser()
        : { data: { user: null } };
      if (!active) return;
      const initialUser = userData.user;
      currentUserId.current = initialUser?.id ?? null;
      setSession(sessionData.session);
      setUser(initialUser);
      if (initialUser) await loadAccess(initialUser.id);
      else setLoading(false);
    }
    void initialize();

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active || event === "INITIAL_SESSION") return;
      const nextUser = nextSession?.user ?? null;
      const nextUserId = nextUser?.id ?? null;
      setSession(nextSession);

      // Token refreshes and other events for the same user must not remount
      // protected pages or discard values held by open forms.
      if (nextUserId === currentUserId.current) {
        setUser(nextUser);
        return;
      }

      currentUserId.current = nextUserId;
      setUser(nextUser);
      if (nextUser) {
        setProfile(null);
        setRoles([]);
        setConsented(false);
        setLoading(true);
        setTimeout(() => {
          if (active && currentUserId.current === nextUser.id) void loadAccess(nextUser.id);
        }, 0);
      } else {
        setProfile(null);
        setRoles([]);
        setConsented(false);
        setLoading(false);
      }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [loadAccess]);

  const value = useMemo<AuthContextValue>(() => ({
    session, user, profile, roles, consented, loading,
    isAdmin: roles.includes("superadmin") || roles.includes("administrador"),
    hasRole: (...requested) => requested.some((role) => roles.includes(role)),
    refreshAccess: async () => { if (user) await loadAccess(user.id); },
    recordConsent: async (marketing) => {
      if (!user) throw new Error("Sessão não encontrada");
      const { error } = await supabase.from("consents").insert({ user_id: user.id, terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, marketing });
      if (error) throw error;
      setConsented(true);
    },
    signOut: async () => {
      const { error } = await supabase.auth.signOut();
      if (error) toast.error(getErrorMessage(error));
    },
  }), [session, user, profile, roles, consented, loading, loadAccess]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth deve ser usado dentro de AuthProvider");
  return context;
}
