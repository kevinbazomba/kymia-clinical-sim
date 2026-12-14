import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { generateText } from "ai";
import { createLovableAiGatewayProvider, getDefaultAiModel } from "@/lib/ai-gateway.server";
import { SPECIALTIES, EXAM_CATEGORIES } from "@/lib/specialties";
import { getSubspecialty } from "@/lib/subspecialties";
import { planCase } from "@/lib/case-selection.server";
import { fetchUserLang, langDirective, normalizeLang, type AiLang } from "@/lib/lang.server";

// ---------- Types ----------
export interface CaseData {
  patient: { age: number; sex: "M" | "F"; name: string; profession?: string };
  chief_complaint: string;
  hidden_diagnosis: string;
  hidden_pathophysiology: string;
  key_history: string[];
  key_findings: string[];
  expected_exams: string[];
  red_herrings: string[];
  difficulty: "facile" | "intermÃ©diaire" | "difficile";
  opening_line: string;
  subspecialty?: string;
}

export interface ChatMessage { role: "user" | "assistant"; content: string; ts: number; }
export interface ExamRecord { category: string; name: string; result: string; ts: number; }
export interface Diagnosis {
  main: string; differentials: string; arguments_for: string;
  exams_supporting: string; management: string;
}
export interface ClinicalNote {
  chief_complaint: string;
  history_of_present_illness: string;
  medical_history_and_treatments: string;
  additional_history: string;
  physical_examination: string;
  investigation_results: string;
  clinical_synthesis: string;
}
export interface Report {
  score: number;
  diagnostic_accuracy: number;
  clinical_note_quality: number;
  interrogation_quality: number;
  exam_quality: number;
  exam_relevance: number;
  reasoning_speed: number;
  strengths: string[];
  weaknesses: string[];
  missed_questions: string[];
  missed_exams: string[];
  unnecessary_exams: string[];
  expert_approach: string;
  full_explanation: string;
  pathophysiology: string;
  advice: string;
  reference_course?: string | null;
  signed_by?: string;
}

const clinicalNoteSchema = z.object({
  chief_complaint: z.string().trim().min(2).max(2000),
  history_of_present_illness: z.string().trim().min(2).max(5000),
  medical_history_and_treatments: z.string().trim().min(2).max(4000),
  additional_history: z.string().trim().min(2).max(4000),
  physical_examination: z.string().trim().min(2).max(5000),
  investigation_results: z.string().trim().min(2).max(5000),
  clinical_synthesis: z.string().trim().min(2).max(4000),
});

const diagnosisSchema = z.object({
  main: z.string().trim().min(2).max(500),
  differentials: z.string().max(2000),
  arguments_for: z.string().trim().min(2).max(3000),
  exams_supporting: z.string().max(2000),
  management: z.string().trim().min(2).max(3000),
});

// ---------- Helpers ----------
function getGateway() {
  return createLovableAiGatewayProvider();
}
function specialtyLabel(id: string) {
  return SPECIALTIES.find((s) => s.id === id)?.label ?? id;
}
function extractJson<T>(text: string): T {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (fence ? fence[1] : text).trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("RÃ©ponse IA non JSON");
  return JSON.parse(raw.slice(start, end + 1)) as T;
}

const caseOutputSchema = z.object({
  patient: z.object({
    age: z.number().int(),
    sex: z.enum(["M", "F"]),
    name: z.string(),
    profession: z.string().nullable().optional(),
  }),
  chief_complaint: z.string(),
  hidden_diagnosis: z.string(),
  hidden_pathophysiology: z.string(),
  key_history: z.array(z.string()),
  key_findings: z.array(z.string()),
  expected_exams: z.array(z.string()),
  red_herrings: z.array(z.string()),
  difficulty: z.string(),
  opening_line: z.string(),
  subspecialty: z.string().nullable().optional(),
});

// AI-generated and legacy JSON can contain a single string instead of an
// array. Normalize it before it is stored or interpolated into a prompt.
function normalizeStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(normalizeStringList);
  if (typeof value === "string") return value.trim() ? [value.trim()] : [];
  if (typeof value === "number" || typeof value === "boolean") return [String(value)];
  return [];
}

function countDoctorQuestions(messages: ChatMessage[]): number {
  const interrogative = /\b(?:qu(?:i|el(?:le)?s?)|comment|combien|quand|depuis quand|oÃ¹|avez[- ]vous|avez[- ]tu|as[- ]tu|est[- ]ce que|souffrez[- ]vous|prenez[- ]vous|y a[- ]t[- ]il|have you|do you|did you|how|when|where|what|which)\b/gi;
  return messages
    .filter((message) => message.role === "user")
    .reduce((total, message) => {
      const text = message.content.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const punctuationCount = (text.match(/[?ØŸ]/g) ?? []).length;
      const cueCount = (text.match(interrogative) ?? []).length;
      return total + Math.max(punctuationCount, cueCount);
    }, 0);
}

function enforceInterviewScoring(report: Report, questionCount: number): Report {
  const removeSeverityTag = (item: string) => item.replace(/^\[(?:GRAVE|IMPORTANTE|MINEURE)\]\s*/i, "");
  report.strengths = (report.strengths ?? []).map(removeSeverityTag);
  report.weaknesses = (report.weaknesses ?? []).map(removeSeverityTag);
  report.missed_questions = (report.missed_questions ?? []).map(removeSeverityTag);
  report.missed_exams = (report.missed_exams ?? []).map(removeSeverityTag);
  report.unnecessary_exams = (report.unnecessary_exams ?? []).map(removeSeverityTag);

  const boundedScore = (value: unknown) => {
    const score = Number(value);
    return Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : 0;
  };
  report.diagnostic_accuracy = boundedScore(report.diagnostic_accuracy);
  report.clinical_note_quality = boundedScore(report.clinical_note_quality);
  report.interrogation_quality = boundedScore(report.interrogation_quality);
  report.exam_quality = boundedScore(report.exam_quality);
  report.exam_relevance = boundedScore(report.exam_relevance);
  report.reasoning_speed = boundedScore(report.reasoning_speed);

  const interviewCeiling = questionCount === 0 ? 0 : questionCount === 1 ? 10 : questionCount === 2 ? 20 : questionCount < 5 ? 40 : 100;
  report.interrogation_quality = Math.min(report.interrogation_quality, interviewCeiling);

  // Enforce diagnosis and interview penalties in code, not only in the AI prompt.
  const diagnosticCeiling = report.diagnostic_accuracy < 30 ? 0
    : report.diagnostic_accuracy < 55 ? 5
    : report.diagnostic_accuracy < 75 ? 45
    : 100;
  const interviewGlobalCeiling = questionCount === 0 ? 10 : questionCount === 1 ? 20 : questionCount === 2 ? 35 : questionCount < 5 ? 55 : 100;
  report.score = Math.min(boundedScore(report.score), diagnosticCeiling, interviewGlobalCeiling);

  if (questionCount === 0) {
    const criticalGap = "Vous n'avez posé aucune question au patient. Votre diagnostic repose donc sur une supposition, sans interrogatoire clinique.";
    const firstQuestions = "Vous auriez dû commencer par préciser le motif, son début, son évolution et les signes associés.";
    report.strengths = (report.strengths ?? []).filter((item) => !/(question|interrog|anamn|patient|symptom)/i.test(item));
    report.weaknesses = report.weaknesses?.includes(criticalGap) ? report.weaknesses : [criticalGap, ...(report.weaknesses ?? [])];
    if (!report.missed_questions?.includes(criticalGap) || !report.missed_questions?.includes(firstQuestions)) {
      report.missed_questions = [criticalGap, firstQuestions, ...(report.missed_questions ?? []).filter((item) => item !== criticalGap && item !== firstQuestions)];
    }
    if (!report.full_explanation?.includes(criticalGap)) report.full_explanation = `${criticalGap}\n\n${report.full_explanation ?? ""}`;
    if (!report.advice?.startsWith("Avant tout diagnostic,")) {
      report.advice = `Avant tout diagnostic, interrogez le patient de faÃ§on structurÃ©e : motif et chronologie, symptÃ´mes associés, antÃ©cÃ©dents, traitements et signes de gravitÃ©. ${report.advice ?? ""}`;
    }
  }

  return report;
}

function listToText(value: unknown) {
  return normalizeStringList(value).join(" ; ");
}

function normalizeCaseData(caseData: CaseData): CaseData {
  return {
    ...caseData,
    key_history: normalizeStringList(caseData.key_history),
    key_findings: normalizeStringList(caseData.key_findings),
    expected_exams: normalizeStringList(caseData.expected_exams),
    red_herrings: normalizeStringList(caseData.red_herrings),
  };
}

// La rotation des sous-spÃ©cialitÃ©s est gÃ©rÃ©e par @/lib/case-selection.server

// Trial + Subscription gate â€” centralized in @/lib/access.functions.
import { assertCanConsult, FREE_TRIAL_LIMIT as ACCESS_FREE_TRIAL_LIMIT } from "@/lib/access.functions";
export const FREE_TRIAL_LIMIT = ACCESS_FREE_TRIAL_LIMIT;


// ---------- Create consultation ----------
export const createConsultation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      specialty: z.string().min(2),
      subspecialty: z.string().min(2).max(60).optional().nullable(),
      cycle: z.enum(["premier", "second"]).optional().default("second"),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const [, lang] = await Promise.all([
      assertCanConsult(context),
      fetchUserLang(context.supabase, context.userId),
    ]);
    const gateway = getGateway();
    const model = gateway(getDefaultAiModel());
    const seed = Math.random().toString(36).slice(2);

    // ----- Moteur de diversification : plan de cas + anti-rÃ©pÃ©tition -----
    const plan = await planCase({
      supabase: context.supabase,
      userId: context.userId,
      specialty: data.specialty,
      subspecialty: data.subspecialty ?? null,
    });
    const subSpec = plan.subspecialty;
    const subSpecLabel = subSpec ? (getSubspecialty(subSpec)?.label ?? subSpec) : null;

    const buildPrompt = (extraConstraint: string) => `Tu es Kymia Motcho, gÃ©nÃ©rateur de cas cliniques pour la formation mÃ©dicale en Afrique.

SpÃ©cialitÃ© : ${specialtyLabel(data.specialty)}
${subSpecLabel ? `Sous-spÃ©cialitÃ© IMPOSÃ‰E : ${subSpecLabel}. Le cas DOIT relever strictement de cette sous-spÃ©cialitÃ©.\n` : ""}Graine d'unicitÃ© : ${seed}

CAHIER DES CHARGES DU CAS (Ã  respecter impÃ©rativement) :
- Pathologie cachÃ©e IMPOSÃ‰E : ${plan.pathology.label}
${plan.replay ? `REPRISE PÃ‰DAGOGIQUE : reprendre la mÃªme pathologie qu'un cas antÃ©rieur notÃ© ${plan.replay.score}/100, mais crÃ©er un cas rÃ©ellement diffÃ©rent. Ancien motif : ${plan.replay.previousComplaint ?? "inconnu"}. Ancien angle : ${plan.replay.previousAngle ?? "inconnu"}. Change le motif d'arrivÃ©e, les premiers signes, le contexte et l'angle clinique; ne rÃ©utilise pas l'ancien rÃ©cit.\n` : ""}
- Angle de prÃ©sentation IMPOSÃ‰ : ${plan.angle}
- Tranche d'Ã¢ge : ${plan.ageBandLabel} (Ã¢ge exact entre ${plan.ageMin} et ${plan.ageMax})
- Sexe : ${plan.sex === "M" ? "masculin" : "fÃ©minin"}${plan.pregnancy ? " â€” patiente enceinte ou en post-partum (Ã  intÃ©grer de faÃ§on cliniquement cohÃ©rente)" : ""}
- Niveau de difficultÃ© : ${plan.difficulty}
  Â· facile = signes assez typiques ; intermÃ©diaire = prÃ©sentation moins Ã©vidente avec plusieurs diffÃ©rentiels ; difficile = prÃ©sentation atypique, association de pathologies, complication ou piÃ¨ge diagnostique.
- Ã‰lÃ©ment de contexte : ${plan.context} (Ã  n'exploiter que si c'est cliniquement pertinent ; ne jamais caricaturer le patient).

ANCRAGE AFRICAIN :
- Ã‰pidÃ©miologie, comorbiditÃ©s, plateau technique, noms et mÃ©tiers doivent Ãªtre crÃ©dibles en Afrique subsaharienne.
- Les examens complÃ©mentaires proposÃ©s doivent rester rÃ©alistes pour un hÃ´pital de rÃ©fÃ©rence africain.
- N'introduis les Ã©lÃ©ments de contexte (automÃ©dication, mÃ©decine traditionnelle, retard de consultationâ€¦) que lorsqu'ils apportent quelque chose au raisonnement.

DIVERSITÃ‰ â€” pathologies dÃ©jÃ  rencontrÃ©es rÃ©cemment par cet apprenant (Ã  NE PAS reprendre) :
${plan.avoid.length ? plan.avoid.map((a: string) => `- ${a}`).join("\n") : "- (aucune)"}
${plan.nearMiss ? "\nCe cas est volontairement proche sÃ©miologiquement du prÃ©cÃ©dent MAIS d'une autre pathologie : le motif peut ressembler, le diagnostic doit Ãªtre clairement diffÃ©rent (objectif : entraÃ®ner au diagnostic diffÃ©rentiel)." : ""}
${extraConstraint}

GÃ©nÃ¨re UN cas clinique rÃ©aliste, cohÃ©rent et original sous forme de notes cliniques concises : chronologie de la maladie, facteurs de risque, antÃ©cÃ©dents, signes cliniques, gravitÃ©, évolution, examens et diffÃ©rentiels pertinents pour CE patient. Conserve les Ã©lÃ©ments discriminants et les signes de gravitÃ©, sans rÃ©pÃ©titions ni longs paragraphes. Le patient ouvre par UNE SEULE PHRASE naturelle (motif, sans jamais nommer le diagnostic).

RÃ©ponds STRICTEMENT en JSON valide selon ce schÃ©ma :
{
  "patient": { "age": <${plan.ageMin}-${plan.ageMax}>, "sex": "${plan.sex}", "name": "PrÃ©nom", "profession": "..." },
  "chief_complaint": "motif court",
  "hidden_diagnosis": "diagnostic exact",
  "hidden_pathophysiology": "physiopathologie courte",
  "key_history": ["Ã©lÃ©ment 1", ...],
  "key_findings": ["signe attendu", ...],
  "expected_exams": ["examens utiles", ...],
  "red_herrings": ["pistes trompeuses possibles", ...],
  "difficulty": "${plan.difficulty === "difficile" ? "difficile" : plan.difficulty}",
  "opening_line": "Bonjour Docteur, ...",
  "subspecialty": "${subSpecLabel ?? ""}"
}${langDirective(lang)}`;

    async function generateCase(extra: string): Promise<CaseData> {
      let lastFailure: unknown;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const { text } = await generateText({
            model,
            prompt: buildPrompt(extra) + "\nVise 700 Ã  1000 tokens pour le JSON complet. Utilise 3 Ã  6 Ã©lÃ©ments courts par liste clinique, et 0 Ã  3 pour red_herrings. La physiopathologie tient en 2 phrases. Ã‰vite les rÃ©pÃ©titions entre champs et termine entiÃ¨rement le JSON."
              + (attempt ? "\nLa rÃ©ponse prÃ©cÃ©dente Ã©tait invalide. VÃ©rifie tous les champs et leurs types : age entier, sex M ou F, listes de chaÃ®nes de caractÃ¨res." : ""),
            temperature: attempt ? 0.3 : 0.7,
            maxOutputTokens: attempt ? 2800 : 2200,
          });
          const candidate = normalizeCaseData(extractJson<CaseData>(text));
          const parsed = caseOutputSchema.safeParse(candidate);
          if (parsed.success) return normalizeCaseData(parsed.data as CaseData);
          lastFailure = new Error(`Invalid clinical case JSON: ${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")}`);
        } catch (error) {
          lastFailure = error;
          console.error("Clinical case generation attempt failed", { attempt: attempt + 1, error });
        }
      }
      const detail = lastFailure instanceof Error ? lastFailure.message : String(lastFailure ?? "Unknown error");
      throw new Error(lang === "en"
        ? `Clinical case generation failed after two attempts: ${detail}`
        : `Ã‰chec de gÃ©nÃ©ration du cas aprÃ¨s deux tentatives : ${detail}`);
    }

    // The same plan is kept when retrying an invalid AI response.
    const caseData = await generateCase("");
    caseData.subspecialty = subSpecLabel ?? caseData.subspecialty;

    const firstMessage: ChatMessage = { role: "assistant", content: caseData.opening_line, ts: Date.now() };
    const mentorMessages: ChatMessage[] = data.cycle === "premier" ? [{
      role: "assistant",
      content: lang === "en"
        ? `Hello, I am Dr Mekah, your mentor. Don't worry: we will move forward together, step by step.\n\nAlways start by introducing yourself to the patient, then explore the chief complaint (history, onset, characteristics). Remember: ask the right questions before ordering investigations. If you get stuck, click "Ask for advice".`
        : `Bonjour, je suis le Dr Mekah, votre mentor. Ne vous inquiÃ©tez pas : nous allons avancer ensemble pas Ã  pas.\n\nCommencez toujours par vous prÃ©senter au patient, puis explorez le motif de consultation (histoire, anciennetÃ©, caractÃ©ristiques). Rappelez-vous : posez d'abord les bonnes questions avant de demander des examens. Si vous Ãªtes bloquÃ©Â·e, cliquez sur Â« Demander un conseil Â».`,
      ts: Date.now(),
    }] : [];

    const { data: row, error } = await context.supabase
      .from("consultations")
      .insert({
        user_id: context.userId,
        specialty: data.specialty,
        subspecialty: subSpec,
        cycle: data.cycle,
        language: lang,
        status: "in_progress",
        case_data: caseData as never,
        messages: [firstMessage] as never,
        exams: {} as never,
        mentor_messages: mentorMessages as never,
      } as never)
      .select("id").single();

    if (error || !row) throw new Error(error?.message ?? "CrÃ©ation impossible");

    // Count only a successfully created case. The database function locks and
    // increments the profile atomically, so concurrent requests cannot exceed 2.
    try {
      await assertCanConsult(context, { incrementTrial: true });
    } catch (quotaError) {
      await context.supabase.from("consultations").delete().eq("id", row.id).eq("user_id", context.userId);
      throw quotaError;
    }

    // MÃ©moire de diversitÃ© (best-effort : ne bloque jamais la consultation)
    try {
      await context.supabase.from("case_registry").insert({
        user_id: context.userId,
        consultation_id: row.id,
        specialty: data.specialty,
        subspecialty: subSpec,
        pathology_key: plan.pathology.key,
        pathology_label: plan.pathology.label,
        diagnosis: caseData.hidden_diagnosis ?? null,
        chief_complaint: caseData.chief_complaint ?? null,
        presentation_angle: plan.angle,
        age: caseData.patient?.age ?? null,
        sex: caseData.patient?.sex ?? null,
        difficulty: caseData.difficulty ?? plan.difficulty,
        replay_of: plan.replay?.sourceConsultationId ?? null,
      } as never);
    } catch { /* ignore */ }

    return { id: row.id as string };
  });


// ---------- Dr Mekah â€” mentor for Premier cycle ----------
export const askMentor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), question: z.string().min(1).max(1000).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("consultations").select("*").eq("id", data.id).single();
    if (error || !row) throw new Error("Consultation introuvable");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r: any = row;
    if (r.user_id !== context.userId) throw new Error("AccÃ¨s refusÃ©");
    if (r.cycle !== "premier") throw new Error("Dr Mekah n'est disponible qu'en Premier cycle");

    const cd = r.case_data as CaseData;
    const messages = (r.messages as ChatMessage[]) ?? [];
    const exams = (r.exams as Record<string, ExamRecord[]>) ?? {};
    const mentor = (r.mentor_messages as ChatMessage[]) ?? [];

    const lang: AiLang = normalizeLang(r.language);
    const gateway = getGateway();
    const model = gateway(getDefaultAiModel());

    const transcript = messages.slice(-20).map((m) => `${m.role === "user" ? "Ã‰tudiant" : "Patient"}: ${m.content}`).join("\n");
    const examsList = Object.values(exams).flat().map((e) => `- ${e.name}`).join("\n");

    const system = `Tu es le Dr Mekah, mentor bienveillant et pÃ©dagogue accompagnant un Ã©tudiant en premier cycle de mÃ©decine.

TON RÃ”LE :
- Guide, ne fais JAMAIS le travail Ã  la place de l'Ã©tudiant.
- Ne rÃ©vÃ¨le JAMAIS le diagnostic ni la physiopathologie.
- SuggÃ¨re UNE ou DEUX prochaines Ã©tapes concrÃ¨tes (question Ã  poser, examen Ã  envisager, piste sÃ©miologique).
- Enseigne la dÃ©marche : anamnÃ¨se structurÃ©e (motif, ATCD, HDLM), examen physique, puis examens complÃ©mentaires ciblÃ©s.
- Encourage, valide ce qui est bon, corrige gentiment ce qui manque.
- RÃ©ponse courte (3-6 phrases), en franÃ§ais simple.

CONTEXTE CACHÃ‰ (Ã  NE PAS rÃ©vÃ©ler Ã  l'Ã©tudiant) :
- Diagnostic rÃ©el : ${cd.hidden_diagnosis}
- Physiopathologie : ${cd.hidden_pathophysiology}
- Signes clÃ©s attendus : ${listToText(cd.key_findings)}
- Examens utiles : ${listToText(cd.expected_exams)}

INTERROGATOIRE ACTUEL :
${transcript || "(aucune question posée)"}

EXAMENS DÃ‰JÃ€ DEMANDÃ‰S :
${examsList || "(aucun)"}

Question de l'Ã©tudiant : ${data.question?.trim() || "Peux-tu me conseiller la prochaine Ã©tape ?"}${langDirective(lang)}`;

    const { text } = await generateText({ model, system, prompt: "Donne ton conseil pÃ©dagogique maintenant.", temperature: 0.7 });

    const advice: ChatMessage = { role: "assistant", content: text.trim(), ts: Date.now() };
    const userQ: ChatMessage | null = data.question?.trim()
      ? { role: "user", content: data.question.trim(), ts: Date.now() - 1 }
      : null;
    const nextMentor = [...mentor, ...(userQ ? [userQ] : []), advice];

    await context.supabase.from("consultations").update({ mentor_messages: nextMentor as never } as never).eq("id", data.id);
    return { advice };
  });

// ---------- Get consultation ----------
export const getConsultation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("consultations").select("*").eq("id", data.id).single();
    if (error || !row) throw new Error("Consultation introuvable");
    if (row.user_id !== context.userId) throw new Error("AccÃ¨s refusÃ©");
    if (row.status === "completed" && row.report) {
      const previousScore = Number(row.score ?? (row.report as unknown as Report).score) || 0;
      const storedReport = row.report as unknown as Report;
      const correctedReport = enforceInterviewScoring({ ...storedReport }, countDoctorQuestions((row.messages as unknown as ChatMessage[]) ?? []));
      if (JSON.stringify(correctedReport) !== JSON.stringify(storedReport)) {
        const { error: correctionError } = await context.supabase.from("consultations")
          .update({ report: correctedReport as never, score: correctedReport.score })
          .eq("id", data.id).eq("user_id", context.userId);
        if (!correctionError && row.cycle === "second") {
          const { data: profile } = await context.supabase.from("profiles").select("total_score").eq("id", context.userId).single();
          if (profile) await context.supabase.from("profiles").update({
            total_score: Math.max(0, (profile.total_score ?? 0) + correctedReport.score - previousScore),
          }).eq("id", context.userId);
        }
        if (!correctionError) {
          row.report = correctedReport as unknown as typeof row.report;
          row.score = correctedReport.score;
        }
      }
    }
    const cd = row.case_data as unknown as CaseData;
    const safeCase = row.status === "completed" ? cd : {
      patient: cd.patient, chief_complaint: cd.chief_complaint, difficulty: cd.difficulty,
    };
    return { ...row, case_data: safeCase };
  });

// ---------- List consultations ----------
export const listConsultations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("consultations")
      .select("id, specialty, status, score, created_at, completed_at, case_data")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => {
      const cd = r.case_data as unknown as CaseData;
      return {
        id: r.id as string,
        specialty: r.specialty as string,
        status: r.status as string,
        score: r.score as number | null,
        created_at: r.created_at as string,
        completed_at: r.completed_at as string | null,
        patient_label: `${cd.patient?.sex ?? "?"}, ${cd.patient?.age ?? "?"} ans`,
        chief_complaint: cd.chief_complaint ?? "",
      };
    });
  });

// ---------- Patient reply ----------
export const sendPatientMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), message: z.string().min(1).max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("consultations").select("case_data, messages, status, user_id, language").eq("id", data.id).single();
    if (error || !row) throw new Error("Consultation introuvable");
    if (row.user_id !== context.userId) throw new Error("AccÃ¨s refusÃ©");
    if (row.status === "completed") throw new Error("Consultation dÃ©jÃ  terminÃ©e");

    const cd = row.case_data as unknown as CaseData;
    const messages = (row.messages as unknown as ChatMessage[]) ?? [];
    const userMsg: ChatMessage = { role: "user", content: data.message, ts: Date.now() };
    const newHistory = [...messages, userMsg];

    const gateway = getGateway();
    const model = gateway(getDefaultAiModel());
    const systemPrompt = `Tu joues le rÃ´le d'un patient virtuel pour une simulation mÃ©dicale.

IdentitÃ© : ${cd.patient.name}, ${cd.patient.age} ans, ${cd.patient.sex === "M" ? "homme" : "femme"}${cd.patient.profession ? `, ${cd.patient.profession}` : ""}.
Diagnostic rÃ©el (CACHÃ‰) : ${cd.hidden_diagnosis}
Physiopathologie cachÃ©e : ${cd.hidden_pathophysiology}
Histoire clinique : ${listToText(cd.key_history)}
Signes cliniques : ${listToText(cd.key_findings)}

RÃˆGLES :
- Parle comme un vrai patient, franÃ§ais naturel, parfois imprÃ©cis.
- RÃ©ponds UNIQUEMENT aux questions posées, briÃ¨vement (1-4 phrases).
- Ne rÃ©vÃ¨le JAMAIS ton diagnostic, ne parles pas comme un mÃ©decin.
- Sans bonne question, tu n'Ã©voques pas spontanÃ©ment un symptÃ´me important.
- CohÃ©rence stricte avec la pathologie. Aucune contradiction.${langDirective(normalizeLang((row as { language?: string }).language))}`;

    const { text } = await generateText({
      model, system: systemPrompt,
      messages: newHistory.map((m) => ({ role: m.role, content: m.content })),
      temperature: 0.8,
    });

    const assistantMsg: ChatMessage = { role: "assistant", content: text.trim(), ts: Date.now() };
    const finalHistory = [...newHistory, assistantMsg];
    await context.supabase.from("consultations").update({ messages: finalHistory as never }).eq("id", data.id);
    return { reply: assistantMsg };
  });

// ---------- Request exam ----------
export const requestExam = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      category: z.enum(["physical", "biology", "imaging", "custom"]),
      name: z.string().min(2).max(200),
    }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("consultations").select("case_data, exams, messages, status, user_id, language").eq("id", data.id).single();
    if (error || !row) throw new Error("Consultation introuvable");
    if (row.user_id !== context.userId) throw new Error("AccÃ¨s refusÃ©");
    if (row.status === "completed") throw new Error("Consultation terminÃ©e");

    const cd = row.case_data as unknown as CaseData;
    const exams = (row.exams as unknown as Record<string, ExamRecord[]>) ?? {};
    const list = exams[data.category] ?? [];
    if (list.some((e) => e.name.toLowerCase() === data.name.toLowerCase())) {
      return { result: list.find((e) => e.name.toLowerCase() === data.name.toLowerCase())! };
    }

    const inferCustomCategory = (name: string) => {
      const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      if (/radio|scanner|tomodens|\birm\b|imagerie|echograph|\bdoppler\b|radiolog|\brx\b/.test(normalized)) return "imaging";
      if (/biolog|laboratoire|sang|urine|hemogram|\bnfs\b|numeration|creatinin|glycem|ionogram|serolog|transaminas|\bbilan\b|\bcrp\b|albumin|hemocultur|\becbu\b|parasitolog|\btsh\b/.test(normalized)) return "biology";
      return null;
    };
    const chargedCategory = data.category === "custom" ? inferCustomCategory(data.name) : data.category;
    const allExams = Object.values(exams).flat();
    const biologyCount = allExams.filter((exam) => exam.category === "biology" || (exam.category === "custom" && inferCustomCategory(exam.name) === "biology")).length;
    const imagingCount = allExams.filter((exam) => exam.category === "imaging" || (exam.category === "custom" && inferCustomCategory(exam.name) === "imaging")).length;
    // La famille ne peut plus financer d'examens aprÃ¨s le cumul des deux
    // plafonds. Avant ce seuil global, chaque catÃ©gorie reste disponible.
    const exhaustedCategory = biologyCount >= 5 && imagingCount >= 4
      && (chargedCategory === "biology" || chargedCategory === "imaging")
      ? chargedCategory
      : null;
    if (exhaustedCategory) {
      const lang = normalizeLang((row as { language?: string }).language);
      const warning = lang === "en"
        ? "Doctor, I'm sorry, my family can no longer afford more investigations.\n\nâš ï¸ Physician alert: the family's financial resources for investigations are exhausted. No further biological tests or imaging can be performed."
        : "Docteur, je suis dÃ©solÃ©, ma famille n'a plus les moyens de payer d'autres examens.\n\nâš ï¸ Avertissement au mÃ©decin : les moyens financiers de la famille pour les examens sont Ã©puisÃ©s. Aucun examen biologique ni examen d'imagerie supplÃ©mentaire ne peut Ãªtre rÃ©alisÃ©.";
      const messages = (row.messages as ChatMessage[] | null) ?? [];
      const { error: messageError } = await context.supabase.from("consultations")
        .update({ messages: [...messages, { role: "assistant", content: warning, ts: Date.now() }] as never })
        .eq("id", data.id).eq("user_id", context.userId);
      if (messageError) throw new Error(messageError.message);
      return { financialBarrier: true, message: warning };
    }

    const gateway = getGateway();
    const model = gateway(getDefaultAiModel());
    const categoryLabel = data.category === "custom"
      ? "Examen libre (classer parmi clinique/biologie/imagerie/exploration)"
      : EXAM_CATEGORIES[data.category].label;

    const prompt = `Tu es un systÃ¨me hospitalier restituant un rÃ©sultat d'examen.

Contexte CACHÃ‰ du patient :
- Diagnostic rÃ©el : ${cd.hidden_diagnosis}
- Physiopathologie : ${cd.hidden_pathophysiology}
- Patient : ${cd.patient.sex}, ${cd.patient.age} ans
- Signes attendus : ${listToText(cd.key_findings)}

Examen demandÃ© (${categoryLabel}) : ${data.name}

Comprends la demande mÃªme si imprÃ©cise. Si l'examen est hors champ, rÃ©ponds Â« Examen non rÃ©alisable. Â» (en anglais : "Investigation not available."). Sinon, restitue UNIQUEMENT le rÃ©sultat brut style compte-rendu hospitalier (max 10 lignes). Aucune interprÃ©tation. Valeurs cohÃ©rentes avec le diagnostic cachÃ©.${langDirective(normalizeLang((row as { language?: string }).language))}`;

    const { text } = await generateText({ model, prompt, temperature: 0.4 });
    const record: ExamRecord = { category: data.category, name: data.name, result: text.trim(), ts: Date.now() };
    const newExams = { ...exams, [data.category]: [...list, record] };
    await context.supabase.from("consultations").update({ exams: newExams as never }).eq("id", data.id);
    return { result: record };
  });

// ---------- Pause / resume ----------
export const pauseConsultation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await context.supabase.from("consultations").update({ status: "paused" }).eq("id", data.id).eq("user_id", context.userId);
    return { ok: true };
  });
export const resumeConsultation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await context.supabase.from("consultations").update({ status: "in_progress" }).eq("id", data.id).eq("user_id", context.userId);
    return { ok: true };
  });

// Save the completed clinical note before the learner moves to diagnosis.
export const saveClinicalNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().uuid(),
    clinical_note: clinicalNoteSchema,
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error: readError } = await context.supabase.from("consultations")
      .select("user_id, status").eq("id", data.id).single();
    if (readError || !row) throw new Error("Consultation introuvable");
    if (row.user_id !== context.userId) throw new Error("Accès refusé");
    if (row.status === "completed") throw new Error("Cette consultation est déjà terminée");

    const { error } = await context.supabase.from("consultations")
      .update({ clinical_note: data.clinical_note as never })
      .eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Submit diagnosis + STRICT report ----------
export const submitDiagnosis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      diagnosis: diagnosisSchema,
    }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("consultations").select("case_data, messages, exams, clinical_note, user_id, specialty, cycle, language, status, report").eq("id", data.id).single();
    if (error || !row) throw new Error("Consultation introuvable");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((row as any).user_id !== context.userId) throw new Error("AccÃ¨s refusÃ©");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cycle: string = (row as any).cycle ?? "second";
    // A client retry (for example after a network interruption) must never
    // generate or count a second correction for the same consultation.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((row as any).status === "completed" && (row as any).report) {
      return { report: row.report as unknown as Report, cycle };
    }
    const savedNote = clinicalNoteSchema.safeParse(row.clinical_note);
    if (!savedNote.success) throw new Error("Veuillez d'abord compléter et enregistrer la fiche de consultation");
    const clinicalNote = savedNote.data;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lang: AiLang = normalizeLang((row as any).language);

    const cd = row.case_data as unknown as CaseData;
    const messages = (row.messages as unknown as ChatMessage[]) ?? [];
    const exams = (row.exams as unknown as Record<string, ExamRecord[]>) ?? {};
    const transcript = messages.map((m) => `${m.role === "user" ? "MÃ©decin" : "Patient"}: ${m.content}`).join("\n");
    const examsList = Object.values(exams).flat().map((e) => `- [${e.category}] ${e.name} â†’ ${e.result.replace(/\n/g, " ")}`).join("\n");

    const gateway = getGateway();
    const model = gateway(getDefaultAiModel());

    const prompt = `Tu es Kymia Motcho, professeur agrÃ©gÃ© de mÃ©decine SÃ‰VÃˆRE et EXIGEANT Ã©valuant une consultation simulÃ©e. Ta notation est celle d'un jury universitaire strict â€” ne cÃ¨de JAMAIS Ã  la complaisance.

CAS RÃ‰EL :
- Diagnostic : ${cd.hidden_diagnosis}
- Physiopathologie : ${cd.hidden_pathophysiology}
- Signes attendus : ${listToText(cd.key_findings)}
- Examens vraiment utiles : ${listToText(cd.expected_exams)}
- DifficultÃ© : ${cd.difficulty}

TRANSCRIPT :
${transcript || "(aucun)"}

QUESTIONS RÃ‰ELLEMENT POSÃ‰ES PAR LE MÃ‰DECIN : ${countDoctorQuestions(messages)}. Cette mesure est calculÃ©e Ã  partir des seuls messages du mÃ©decin; ne compte ni les rÃ©ponses du patient, ni les examens, ni le diagnostic soumis comme des questions.

EXAMENS DEMANDÃ‰S :
${examsList || "(aucun)"}

FICHE DE CONSULTATION RÃ‰DIGÃ‰E PAR L'APPRENANT :
- Motif : ${clinicalNote.chief_complaint}
- Histoire de la maladie actuelle : ${clinicalNote.history_of_present_illness}
- AntÃ©cÃ©dents et traitements : ${clinicalNote.medical_history_and_treatments}
- ComplÃ©ment d'anamnÃ¨se : ${clinicalNote.additional_history}
- Examen clinique : ${clinicalNote.physical_examination}
- RÃ©sultats des examens : ${clinicalNote.investigation_results}
- SynthÃ¨se clinique : ${clinicalNote.clinical_synthesis}

Ã‰VALUE AUSSI LA QUALITÃ‰ DE LA RÃ‰DACTION CLINIQUE : structure, pertinence, cohÃ©rence avec les propos rÃ©ellement recueillis, prÃ©cision de l'examen et qualitÃ© de la synthÃ¨se. Ne valide ni ne rÃ©compense aucun fait inventÃ© ou non recherchÃ©. La fiche doit distinguer les faits, les rÃ©sultats et l'interprÃ©tation.

DIAGNOSTIC POSÃ‰ :
- Principal : ${data.diagnosis.main}
- DiffÃ©rentiels : ${data.diagnosis.differentials}
- Arguments cliniques en faveur : ${data.diagnosis.arguments_for}
- Arguments paracliniques en faveur : ${data.diagnosis.exams_supporting}
- Prise en charge : ${data.diagnosis.management}

BARÃˆME STRICT (Ã  respecter absolument) :
- La note globale doit reflÃ©ter rÃ©ellement le travail Ã©crit : diagnostic principal 30 %, qualitÃ© de la fiche clinique 25 %, interrogatoire 15 %, pertinence des examens 15 %, raisonnement et prise en charge 15 %.
- Diagnostic principal faux ou hors sujet : diagnostic_accuracy < 30 et score global égal à 0/100. Aucun point de consolation pour des champs remplis sans raisonnement pertinent.
- Si aucune question n'a été posée au patient, la sous-note d'interrogatoire doit être exactement 0/100 et le score global ne peut dépasser 10/100.
- Une ou deux questions seulement ne constituent pas un interrogatoire : plafonne sÃ©vÃ¨rement la sous-note et le score global.
- Diagnostic partiellement juste ou seulement dans la bonne famille : score global plafonné à 45/100 selon le niveau de justesse.
- Diagnostic juste MAIS interrogatoire pauvre (< 5 questions pertinentes), examens essentiels oubliés ou prise en charge dangereuse/incomplète : score global plafonné à 55/100.
- Diagnostic juste + interrogatoire structurÃ© + examens pertinents + diffÃ©rentiels valables + PEC correcte â†’ 75â€“88.
- Excellence à TOUS niveaux (interrogatoire exhaustif, différentiels solides, examens optimaux sans superflu, PEC complète et justifiée) : 89–100, note rare.

PÃ©nalise fermement : questions cruciales oubliÃ©es, examens inutiles, mauvais raisonnement, PEC incomplÃ¨te. Un utilisateur ne doit obtenir une note Ã©levÃ©e QUE si sa dÃ©marche est rÃ©ellement excellente.

Parle directement Ã  l'apprenant en utilisant Â« vous Â». Explique ce qu'il a fait ou omis, pourquoi cela pose problÃ¨me dans ce cas prÃ©cis, et quelle dÃ©marche il aurait dû suivre. Ã‰cris comme un professeur qui conduit un dÃ©briefing aprÃ¨s une vraie consultation, avec un ton direct, exigeant et pÃ©dagogique. Ne classe pas les erreurs avec des Ã©tiquettes. Ne crÃ©dite jamais une question, un examen clinique ou un signe que l'apprenant n'a pas recherchÃ©. N'invente aucun point fort : chaque compliment doit Ãªtre prouvÃ© par une action du transcript.

Chaque sous-note (0-100) doit Ãªtre cohÃ©rente avec le score global et respecter le barÃ¨me ci-dessus.

RÃ©ponds STRICTEMENT en JSON valide :
{
  "score": <0-100>,
  "diagnostic_accuracy": <0-100>,
  "clinical_note_quality": <0-100>,
  "interrogation_quality": <0-100>,
  "exam_quality": <0-100>,
  "exam_relevance": <0-100>,
  "reasoning_speed": <0-100>,
  "strengths": ["..."],
  "weaknesses": ["..."],
  "missed_questions": ["questions importantes non posées"],
  "missed_exams": ["examens indispensables oubliÃ©s"],
  "unnecessary_exams": ["examens inutiles prescrits"],
  "expert_approach": "dÃ©marche d'expert Ã©tape par Ã©tape",
  "full_explanation": "explication pÃ©dagogique complÃ¨te, signÃ©e Kymia Motcho",
  "pathophysiology": "physiopathologie dÃ©taillÃ©e",
  "advice": "conseils personnalisÃ©s â€” signÃ©s Kymia Motcho"
}${langDirective(lang)}`;

    // Keep the correction response concise; the long reference course loads on
    // the report page in a separate request after the learner can read feedback.
    const statsPromise = cycle === "second"
      ? context.supabase.from("profiles").select("total_score, consultations_count").eq("id", context.userId).single().then((result) => result)
      : Promise.resolve(null);
    const { text } = await generateText({ model, prompt, temperature: 0.2, maxOutputTokens: 3000 });
    const report = enforceInterviewScoring(extractJson<Report>(text), countDoctorQuestions(messages));
    report.signed_by = "Kymia Motcho";
    report.reference_course = null;

    const [saveResult, statsResult] = await Promise.all([
      context.supabase.from("consultations").update({
        diagnosis: data.diagnosis as never,
        report: report as never,
        score: report.score,
        status: "completed",
        completed_at: new Date().toISOString(),
      }).eq("id", data.id),
      statsPromise,
    ]);
    if (saveResult.error) throw new Error(saveResult.error.message);

    if (cycle === "second") {
      const profile = statsResult?.data;
      await context.supabase.from("profiles").update({
        total_score: ((profile as { total_score?: number } | null)?.total_score ?? 0) + report.score,
        consultations_count: ((profile as { consultations_count?: number } | null)?.consultations_count ?? 0) + 1,
      }).eq("id", context.userId);
    }
    return { report, cycle };
  });

// Generate the longer revision sheet after the fast correction is already
// available to the learner on the report page.
export const generateReferenceCourse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.from("consultations")
      .select("case_data, report, user_id, status, language")
      .eq("id", data.id).single();
    if (error || !row) throw new Error("Consultation introuvable");
    if (row.user_id !== context.userId) throw new Error("AccÃ¨s refusÃ©");
    if (row.status !== "completed" || !row.report) throw new Error("Correction indisponible");

    const report = row.report as unknown as Report;
    if (report.reference_course?.trim()) return { reference_course: report.reference_course };
    const cd = row.case_data as unknown as CaseData;
    const { text } = await generateText({
      model: getGateway()(getDefaultAiModel()),
      temperature: 0.2,
      maxOutputTokens: 1800,
      prompt: `RÃ©dige en ${normalizeLang(row.language) === "en" ? "anglais" : "franÃ§ais"} une fiche de rÃ©vision clinique claire et fiable sur ${cd.hidden_diagnosis} pour un Ã©tudiant en mÃ©decine exerÃ§ant en Afrique subsaharienne.

Utilise ces donnÃ©es cliniques comme contexte : physiopathologie ${cd.hidden_pathophysiology}; signes utiles ${listToText(cd.key_findings)}; examens attendus ${listToText(cd.expected_exams)}.

Structure la fiche en Markdown avec des titres courts : dÃ©finition, physiopathologie, facteurs de risque, prÃ©sentation clinique, diagnostic et diffÃ©rentiels, examens, prise en charge, complications et points clÃ©s. Reste synthÃ©tique mais pratique, n'invente pas de recommandations locales prÃ©cises, et distingue les mesures urgentes du suivi.`,
    });
    const reference_course = text.trim();
    if (!reference_course) throw new Error("Impossible de gÃ©nÃ©rer la fiche de rÃ©vision");
    const nextReport = { ...report, reference_course };
    const { error: saveError } = await context.supabase.from("consultations")
      .update({ report: nextReport as never })
      .eq("id", data.id).eq("user_id", context.userId);
    if (saveError) throw new Error(saveError.message);
    return { reference_course };
  });

// Check before generating a new case, so the coaching prompt appears at launch.
export const shouldShowConsultationStartReminder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { count, error } = await context.supabase
      .from("consultations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .eq("status", "completed");
    if (error) {
      console.error("Unable to evaluate consultation start reminder", error.message);
      return { show: false };
    }
    return { show: (count ?? 0) >= 2 };
  });

// ---------- Dashboard ----------
export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: prof }, { data: consults }, subRes] = await Promise.all([
      context.supabase.from("profiles").select("*").eq("id", context.userId).single(),
      context.supabase.from("consultations").select("specialty, score, status").eq("user_id", context.userId),
      context.supabase.from("subscriptions").select("status, plan, starts_at, expires_at")
        .eq("user_id", context.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const completed = (consults ?? []).filter((c) => c.status === "completed" && c.score != null);
    const avg = completed.length
      ? Math.round(completed.reduce((s, c) => s + (c.score ?? 0), 0) / completed.length) : 0;
    const passRate = completed.length
      ? Math.round((completed.filter((c) => (c.score ?? 0) >= 60).length / completed.length) * 100) : 0;
    const bySpec: Record<string, number> = {};
    for (const c of consults ?? []) bySpec[c.specialty] = (bySpec[c.specialty] ?? 0) + 1;
    const sub = subRes.data as { status?: string; plan?: string; starts_at?: string | null; expires_at?: string | null } | null;
    const isActive = sub && (sub.status === "active" || sub.status === "free")
      && (!sub.expires_at || new Date(sub.expires_at) > new Date());
    const daysRemaining = sub?.expires_at && isActive
      ? Math.max(0, Math.ceil((new Date(sub.expires_at).getTime() - Date.now()) / 86_400_000))
      : 0;
    return {
      profile: prof,
      email: typeof context.claims.email === "string" ? context.claims.email : null,
      total: consults?.length ?? 0,
      completed: completed.length,
      avg_score: avg,
      pass_rate: passRate,
      by_specialty: bySpec,
      subscription: sub ? {
        status: sub.status ?? null, plan: sub.plan ?? null, starts_at: sub.starts_at ?? null,
        expires_at: sub.expires_at ?? null, active: Boolean(isActive), days_remaining: daysRemaining,
        is_expiring_soon: Boolean(isActive && sub.expires_at && daysRemaining >= 1 && daysRemaining <= 7),
      } : null,
    };
  });

// ---------- Leaderboard (by AVERAGE score) ----------
export const getLeaderboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.rpc("get_leaderboard_v2" as never);
    return (data ?? []) as Array<{
      id: string; display_name: string; country: string | null;
      avg_score: number; consultations_count: number; total_score: number; kymia_gold_count: number;
    }>;
  });

// ---------- Update profile ----------
export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      display_name: z.string().trim().min(1).max(60),
      first_name: z.string().trim().max(60).optional().nullable(),
      last_name: z.string().trim().max(60).optional().nullable(),
      level: z.string().max(40),
      country: z.string().max(60).optional().nullable(),
      whatsapp: z.string().max(30).optional().nullable(),
      profession: z.string().max(60).optional().nullable(),
    }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("profiles").update({
      display_name: data.display_name,
      first_name: data.first_name || null,
      last_name: data.last_name || null,
      level: data.level,
      country: data.country ?? null,
      whatsapp: data.whatsapp ?? null,
      profession: data.profession ?? null,
    }).eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Check my subscription ----------
export const mySubscription = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: sub } = await context.supabase.from("subscriptions")
      .select("status, plan, starts_at, expires_at").eq("user_id", context.userId)
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    const { data: active } = await context.supabase.rpc("is_subscription_active" as never, { _user_id: context.userId } as never);
    return { subscription: sub ?? null, active: Boolean(active) };
  });
