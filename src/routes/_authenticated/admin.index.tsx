import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminStats } from "@/lib/admin.functions";
import {
  Loader2,
  Users,
  BadgeCheck,
  Ban,
  ClockAlert,
  Activity,
  Trophy,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminDashboard,
});

interface Stats {
  total_users?: number;
  active_subs?: number;
  expired_subs?: number;
  suspended_subs?: number;
  total_consultations?: number;
  completed_consultations?: number;
  by_specialty?: Record<string, number>;
  top_users?: Array<{
    id: string;
    display_name: string;
    total_score: number;
    consultations_count: number;
  }>;
}

const cardStyles = [
  { icon: Users, tone: "text-sky-300 bg-sky-400/10 ring-sky-300/15", glow: "from-sky-500/10" },
  {
    icon: BadgeCheck,
    tone: "text-emerald-300 bg-emerald-400/10 ring-emerald-300/15",
    glow: "from-emerald-500/10",
  },
  {
    icon: ClockAlert,
    tone: "text-amber-300 bg-amber-400/10 ring-amber-300/15",
    glow: "from-amber-500/10",
  },
  { icon: Ban, tone: "text-rose-300 bg-rose-400/10 ring-rose-300/15", glow: "from-rose-500/10" },
  {
    icon: Activity,
    tone: "text-violet-300 bg-violet-400/10 ring-violet-300/15",
    glow: "from-violet-500/10",
  },
  { icon: Activity, tone: "text-primary bg-primary/10 ring-primary/15", glow: "from-primary/10" },
];

function AdminDashboard() {
  const fn = useServerFn(adminStats);
  const { data, isLoading } = useQuery({ queryKey: ["admin-stats"], queryFn: () => fn() });
  const s = (data ?? {}) as Stats;
  const cards = [
    { label: "Utilisateurs inscrits", value: s.total_users ?? 0 },
    { label: "Abonnements actifs", value: s.active_subs ?? 0 },
    { label: "Abonnements expirés", value: s.expired_subs ?? 0 },
    { label: "Abonnements suspendus", value: s.suspended_subs ?? 0 },
    { label: "Consultations totales", value: s.total_consultations ?? 0 },
    { label: "Consultations terminées", value: s.completed_consultations ?? 0 },
  ];
  const specialties = Object.entries(s.by_specialty ?? {}).sort((a, b) => b[1] - a[1]);
  const specialtyTotal = specialties.reduce((sum, [, count]) => sum + count, 0);

  if (isLoading)
    return (
      <div className="grid min-h-72 place-items-center">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );

  return (
    <div className="space-y-7">
      <section className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900 via-slate-900 to-primary/10 p-6 shadow-2xl shadow-black/20 sm:p-8">
        <div className="absolute -right-12 -top-24 -z-10 h-72 w-72 rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 -z-10 h-56 w-56 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
              <Sparkles className="h-3.5 w-3.5" /> Vue d’ensemble
            </span>
            <h2 className="mt-4 font-serif text-3xl text-white sm:text-4xl">
              Bonjour, administrateur
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
              Suivez l’activité de Kymia et gérez les accès depuis votre espace de pilotage.
            </p>
          </div>
          <Link to="/admin/users">
            <Button className="rounded-xl bg-primary px-4 text-primary-foreground shadow-lg shadow-primary/15 hover:bg-primary/90">
              <Users className="mr-2 h-4 w-4" /> Gérer les utilisateurs{" "}
              <ArrowUpRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      <section
        aria-label="Indicateurs de la plateforme"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        {cards.map((card, i) => {
          const Icon = cardStyles[i].icon;
          return (
            <article
              key={card.label}
              className={`group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-gradient-to-br ${cardStyles[i].glow} to-slate-900/80 p-5 shadow-lg shadow-black/10 transition duration-200 hover:-translate-y-0.5 hover:border-white/15`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium tracking-wide text-slate-400">{card.label}</p>
                  <p className="mt-3 font-serif text-3xl tabular-nums text-white">
                    {card.value.toLocaleString("fr-FR")}
                  </p>
                </div>
                <span
                  className={`grid h-10 w-10 place-items-center rounded-xl ring-1 ${cardStyles[i].tone}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
              </div>
              <div className="absolute -bottom-8 -right-5 h-20 w-20 rounded-full bg-white/[0.02] transition group-hover:scale-150" />
            </article>
          );
        })}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <article className="rounded-2xl border border-white/[0.07] bg-slate-900/65 p-5 shadow-lg shadow-black/10 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                Vue d’activité
              </p>
              <h3 className="mt-1 font-serif text-xl text-white">Consultations par spécialité</h3>
            </div>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-400">
              {specialtyTotal.toLocaleString("fr-FR")} au total
            </span>
          </div>
          {specialties.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
              Les premières consultations apparaîtront ici.
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {specialties.map(([spec, count], i) => {
                const pct = specialtyTotal ? Math.round((count / specialtyTotal) * 100) : 0;
                return (
                  <div key={spec}>
                    <div className="mb-2 flex items-center justify-between gap-4 text-sm">
                      <span className="capitalize text-slate-200">{spec.replace(/_/g, " ")}</span>
                      <span className="tabular-nums text-slate-400">
                        {count} <span className="ml-1 text-xs text-slate-500">· {pct}%</span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${i === 0 ? "bg-primary" : "bg-primary/60"} transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-white/[0.07] bg-slate-900/65 p-5 shadow-lg shadow-black/10 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-400/10 text-amber-300 ring-1 ring-amber-300/15">
              <Trophy className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-300">
                Engagement
              </p>
              <h3 className="font-serif text-xl text-white">Membres les plus actifs</h3>
            </div>
          </div>
          <div className="mt-5 space-y-2">
            {(s.top_users ?? []).length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
                Aucune activité à afficher pour le moment.
              </p>
            )}
            {(s.top_users ?? []).map((user, i) => (
              <div
                key={user.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.04] bg-slate-800/40 px-3 py-3 transition hover:bg-slate-800/80"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-bold ${i === 0 ? "bg-amber-300/15 text-amber-200" : "bg-slate-700 text-slate-300"}`}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="truncate text-sm font-medium text-slate-200">
                    {user.display_name || "Membre"}
                  </span>
                </div>
                <span className="shrink-0 text-right text-xs tabular-nums text-slate-400">
                  {user.consultations_count} consult.<span className="text-slate-600"> · </span>
                  {user.total_score} pts
                </span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
