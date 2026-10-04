import { createFileRoute, Outlet, redirect, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { checkAdmin } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck,
  LayoutDashboard,
  Users,
  LogOut,
  ArrowLeft,
  Shuffle,
  Activity,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Administration — Kymia" }] }),
  beforeLoad: async () => {
    // Verify admin role server-side; non-admins get redirected home
    try {
      const res = await checkAdmin();
      if (!res.isAdmin) throw redirect({ to: "/home" });
    } catch (e) {
      // Redirect throws; rethrow. Otherwise deny.
      if (e && typeof e === "object" && "to" in e) throw e;
      throw redirect({ to: "/home" });
    }
  },
  component: AdminLayout,
});

function AdminLayout() {
  const router = useRouter();
  const qc = useQueryClient();

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", search: { mode: "signin" }, replace: true });
  }

  return (
    <div className="-mx-4 -my-6 min-h-[calc(100vh-8rem)] bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.10),_transparent_48%),linear-gradient(to_bottom,_#070b16,_#0b1220_45%,_#080d18)] text-slate-100">
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-slate-950/80 shadow-lg shadow-black/20 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-primary/30 to-primary/5 text-primary ring-1 ring-primary/20 shadow-lg shadow-primary/10">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
                Espace sécurisé
              </p>
              <h1 className="font-serif text-lg leading-tight tracking-wide">
                Administration Kymia
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/home">
              <Button
                variant="ghost"
                size="sm"
                className="text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <ArrowLeft className="mr-1 h-4 w-4" />
                Retour app
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={signOut}
              className="text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
        <nav
          aria-label="Navigation administration"
          className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-3 sm:px-6"
        >
          <AdminLink to="/admin" icon={<LayoutDashboard className="h-4 w-4" />}>
            Tableau de bord
          </AdminLink>
          <AdminLink to="/admin/users" icon={<Users className="h-4 w-4" />}>
            Utilisateurs & abonnements
          </AdminLink>
          <AdminLink to="/admin/activity" icon={<Activity className="h-4 w-4" />}>
            Activité
          </AdminLink>
          <AdminLink to="/admin/diversity" icon={<Shuffle className="h-4 w-4" />}>
            Diversité des cas
          </AdminLink>
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-3 py-5 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}

function AdminLink({
  to,
  icon,
  children,
}: {
  to: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-2 whitespace-nowrap rounded-xl border border-transparent px-3.5 py-2 text-[13px] font-medium text-slate-400 transition duration-200 hover:border-white/[0.06] hover:bg-white/[0.04] hover:text-white [&.active]:border-primary/20 [&.active]:bg-primary/10 [&.active]:text-primary"
      activeProps={{ className: "active" }}
      activeOptions={{ exact: true }}
    >
      {icon}
      {children}
    </Link>
  );
}
