import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";
import { KymiaFooter } from "@/components/KymiaFooter";

type LegalSection = { title: string; body: string };
type DocumentContent = { title: string; intro: string; sections: LegalSection[] };

const contact = "kymialab@gmail.com · WhatsApp : +243 990 918 446";

const documents: Record<string, DocumentContent> = {
  "a-propos": {
    title: "À propos de Kymia",
    intro:
      "Kymia est une plateforme d’apprentissage et de simulation clinique destinée aux étudiants en médecine et aux professionnels de santé en formation.",
    sections: [
      {
        title: "Apprendre par la simulation",
        body: "La plateforme propose des cas cliniques simulés, un dialogue avec un patient virtuel, des examens complémentaires, puis un rapport pédagogique pour aider l’apprenant à analyser sa démarche.",
      },
    ],
  },
  "notre-mission": {
    title: "Notre mission",
    intro:
      "Aider les apprenants en santé à exercer leur raisonnement clinique dans un environnement pédagogique, structuré et accessible.",
    sections: [
      {
        title: "Une pratique complémentaire",
        body: "Kymia encourage une progression régulière : préparer ses connaissances, mener une simulation, étudier les retours et reprendre les notions à consolider. Les contenus sont conçus à des fins pédagogiques et ne remplacent ni l’enseignement clinique supervisé ni la prise en charge réelle d’un patient.",
      },
    ],
  },
  faq: {
    title: "Questions fréquentes",
    intro: "Quelques repères pour utiliser Kymia.",
    sections: [
      {
        title: "Comment créer un compte ?",
        body: "Inscrivez-vous avec une adresse e-mail et les informations demandées. Gardez vos identifiants confidentiels et utilisez une adresse à laquelle vous avez accès.",
      },
      {
        title: "Kymia remplace-t-elle un avis médical ?",
        body: "Non. Kymia est un outil de formation par simulation. Ses cas et corrections ne constituent pas un diagnostic ou une recommandation de soin.",
      },
      {
        title: "Besoin d’aide ?",
        body: `Écrivez-nous à ${contact} en précisant l’adresse e-mail de votre compte et la nature de votre demande.`,
      },
    ],
  },
  "centre-aide": {
    title: "Centre d’aide",
    intro: "Retrouvez ici les premiers conseils pour utiliser votre espace Kymia.",
    sections: [
      {
        title: "Compte et profil",
        body: "Vous pouvez consulter et modifier les informations de votre profil depuis l’onglet Profil. En cas de difficulté de connexion, contactez l’assistance depuis l’adresse e-mail liée à votre compte.",
      },
      {
        title: "Consultations et rapports",
        body: "Les simulations commencées et les rapports disponibles se retrouvent dans votre espace et votre historique. Pour un meilleur apprentissage, révisez les notions utiles avant de lancer un cas.",
      },
      {
        title: "Assistance",
        body: `Pour toute difficulté technique ou question sur votre compte, contactez-nous : ${contact}.`,
      },
    ],
  },
  "ressources-pedagogiques": {
    title: "Ressources pédagogiques",
    intro:
      "Kymia met à votre disposition des simulations et des retours pour soutenir vos révisions.",
    sections: [
      {
        title: "Tirer parti d’une simulation",
        body: "Lisez attentivement le rapport de correction, repérez les éléments du raisonnement à renforcer, puis consultez vos références de cours avant une nouvelle simulation.",
      },
      {
        title: "Un cadre d’entraînement",
        body: "Les cas sont fictifs et ont une finalité pédagogique. Ils ne remplacent pas les recommandations officielles, les cours validés par votre établissement ou l’encadrement d’un professionnel.",
      },
    ],
  },
  "support-utilisateur": {
    title: "Support utilisateur",
    intro:
      "L’équipe Kymia peut vous aider à résoudre un problème lié à votre compte ou à la plateforme.",
    sections: [
      {
        title: "Nous contacter",
        body: `E-mail : kymialab@gmail.com\nWhatsApp : +243 990 918 446\nPour accélérer le traitement, indiquez l’adresse e-mail de votre compte, l’appareil utilisé et une description du problème. N’envoyez jamais votre mot de passe.`,
      },
    ],
  },
  "mentions-legales": {
    title: "Mentions légales",
    intro: "Les présentes informations concernent le site kymia.site et la plateforme Kymia.",
    sections: [
      {
        title: "Éditeur du site",
        body: "Nom commercial : Kymia.\nResponsable de publication : Dr Kymia Motcho.\nE-mail : kymialab@gmail.com.\nTéléphone / WhatsApp : +243 990 918 446.\nLa dénomination légale complète de l’éditeur, son adresse physique et, le cas échéant, ses numéros d’immatriculation doivent être ajoutés par le responsable avant publication définitive.",
      },
      {
        title: "Hébergement et services techniques",
        body: "La plateforme s’appuie sur Supabase pour les fonctions de base de données et d’authentification, ainsi que sur des services techniques d’hébergement et de traitement de requêtes par intelligence artificielle. Les prestataires peuvent évoluer avec l’infrastructure de Kymia.",
      },
      {
        title: "Objet du service",
        body: "Kymia fournit un service numérique de formation par simulation clinique. Les informations affichées sur le site sont pédagogiques et ne constituent pas un avis médical.",
      },
    ],
  },
  cgu: {
    title: "Conditions générales d’utilisation (CGU)",
    intro:
      "En créant un compte ou en utilisant Kymia, vous acceptez ces règles. Si vous ne les acceptez pas, veuillez ne pas utiliser la plateforme.",
    sections: [
      {
        title: "Le service Kymia",
        body: "Kymia propose des simulations cliniques, des retours pédagogiques, un historique d’activité et des espaces d’échange entre utilisateurs. Le service est destiné à l’apprentissage et ne fournit ni diagnostic médical ni conseil de prise en charge pour une situation réelle.",
      },
      {
        title: "Compte et sécurité",
        body: "Vous devez fournir des informations exactes, maintenir à jour votre adresse e-mail et protéger vos identifiants. Vous êtes responsable des actions réalisées depuis votre compte. Prévenez l’assistance si vous soupçonnez un accès non autorisé.",
      },
      {
        title: "Utilisation responsable",
        body: "Utilisez Kymia dans le respect des lois, des autres utilisateurs et des droits de propriété intellectuelle. Il est interdit de perturber le service, de tenter d’accéder aux données d’autrui ou de publier des contenus illicites, injurieux ou portant atteinte à la vie privée. Dans la Salle de garde, les contributions visibles par les autres membres doivent rester respectueuses.",
      },
      {
        title: "Données de patients",
        body: "N’entrez jamais dans Kymia le nom, les coordonnées, les images, le dossier ou tout autre renseignement permettant d’identifier un patient réel. Utilisez uniquement les cas fictifs de la plateforme ou des exemples irréversiblement anonymisés.",
      },
      {
        title: "Abonnements et accès payant",
        body: "Les offres, leur durée et leur prix sont affichés dans la plateforme ou confirmés par le canal de vente indiqué par Kymia avant paiement. L’accès payant commence après vérification du paiement et activation de l’abonnement. Sauf mention expresse, l’abonnement ne se renouvelle pas automatiquement. Le renouvellement anticipé peut donner droit à sept jours offerts, sous réserve de validation du paiement et de l’éligibilité de l’abonnement.",
      },
      {
        title: "Disponibilité et évolution",
        body: "Kymia s’efforce de maintenir le service accessible et de protéger son bon fonctionnement, mais ne garantit pas une disponibilité sans interruption. Certaines fonctions peuvent être corrigées, suspendues ou modifiées. En cas de violation des présentes règles ou d’usage portant atteinte au service ou à autrui, Kymia peut limiter ou suspendre l’accès, en tenant compte de la situation.",
      },
      {
        title: "Contact et mise à jour",
        body: `Pour toute question relative aux CGU : ${contact}. Kymia peut mettre à jour ces conditions ; la date de mise à jour sera alors indiquée sur cette page.`,
      },
    ],
  },
  "politique-confidentialite": {
    title: "Politique de confidentialité",
    intro:
      "Cette politique décrit les données utilisées pour faire fonctionner Kymia, protéger les comptes et fournir les fonctions pédagogiques de la plateforme.",
    sections: [
      {
        title: "Responsable et contact",
        body: `Le service est exploité sous le nom Kymia. Pour toute question sur vos données ou pour exercer une demande, contactez ${contact}. L’identité juridique et l’adresse du responsable de traitement doivent être complétées dans les mentions légales.`,
      },
      {
        title: "Données traitées",
        body: "Selon les fonctions utilisées, Kymia traite les données de compte et d’authentification (adresse e-mail et identifiant) ; les informations de profil fournies à l’inscription ou modifiées ensuite (nom affiché, pays, profession, niveau et numéro WhatsApp) ; les données d’abonnement ; les consultations simulées, échanges avec le patient virtuel, examens demandés, rapports, scores et statistiques ; ainsi que les publications, réponses et réactions de la Salle de garde. Les messages administratifs et notes de suivi peuvent aussi être associés au profil.",
      },
      {
        title: "Pourquoi ces données sont utilisées",
        body: "Elles servent à créer et sécuriser votre compte, fournir les simulations et rapports, conserver votre historique, gérer les abonnements, assurer le support, modérer les espaces communautaires, prévenir les abus et mesurer l’utilisation pédagogique de la plateforme. Les requêtes nécessaires à la génération de contenus par intelligence artificielle peuvent être transmises au service d’IA configuré par Kymia.",
      },
      {
        title: "Données de patients : précaution essentielle",
        body: "Kymia est un simulateur pédagogique ; il ne doit pas recevoir de données permettant d’identifier de vrais patients. N’y saisissez aucun nom, numéro de dossier, photographie, coordonnée ou autre détail directement identifiant. Si vous avez partagé de telles informations par erreur, contactez l’assistance pour demander leur retrait.",
      },
      {
        title: "Prestataires et destinataires",
        body: "Les données sont accessibles aux personnes habilitées à administrer Kymia et peuvent être traitées par les prestataires techniques nécessaires à l’hébergement, à l’authentification, à la base de données et aux fonctions d’intelligence artificielle. Ces prestataires ne doivent recevoir que les informations nécessaires au service concerné. Certaines opérations peuvent impliquer un traitement dans un pays différent du vôtre ; contactez-nous pour obtenir des précisions sur l’infrastructure utilisée.",
      },
      {
        title: "Conservation et sécurité",
        body: "Les données sont conservées pendant la durée nécessaire à la fourniture du service, à la sécurité du compte, au suivi de l’abonnement et au respect des obligations applicables. Les durées précises dépendent de la catégorie de données et des contraintes techniques ou légales. Kymia met en œuvre des mesures de sécurité adaptées, sans pouvoir garantir qu’un service en ligne est exempt de tout risque.",
      },
      {
        title: "Vos demandes",
        body: "Vous pouvez demander l’accès à vos données, leur rectification ou leur suppression, et vous opposer à certains traitements lorsque les règles applicables le permettent. Écrivez à l’assistance depuis l’adresse de votre compte en précisant votre demande. Une vérification d’identité peut être nécessaire. Certaines données peuvent être conservées lorsqu’une obligation légale ou un besoin de sécurité le justifie.",
      },
      {
        title: "Évolution de la politique",
        body: "Cette politique sera actualisée si les données ou les fonctions de Kymia évoluent. La date de dernière mise à jour figurera sur cette page.",
      },
    ],
  },
  "politique-cookies": {
    title: "Politique de cookies",
    intro:
      "Kymia utilise des cookies nécessaires à certaines fonctions et un stockage local du navigateur pour mémoriser vos réglages. Aucun outil publicitaire ou de mesure d’audience optionnel n’est configuré dans la version actuelle du site.",
    sections: [
      {
        title: "Éléments nécessaires",
        body: "Un cookie technique peut mémoriser l’état d’ouverture de la barre latérale. Le stockage local du navigateur peut conserver votre session de connexion, votre thème, la langue choisie et certaines préférences d’interface ou d’installation de l’application. Ces éléments servent au fonctionnement du site et à la conservation de vos réglages.",
      },
      {
        title: "Pas de publicité personnalisée",
        body: "La version actuelle ne dépose pas de cookies publicitaires ni de traceurs d’audience optionnels. Si de tels outils sont ajoutés, cette politique sera mise à jour et un choix préalable sera proposé lorsque les règles applicables l’exigent.",
      },
      {
        title: "Gérer ou supprimer les éléments",
        body: "Le bouton « Gérer mes préférences de cookies » ouvre le récapitulatif des éléments utilisés. Les éléments strictement nécessaires à la connexion et à la sécurité ne peuvent pas être désactivés depuis ce panneau. Vous pouvez supprimer les données de site dans les réglages de votre navigateur ; cela peut vous déconnecter et réinitialiser vos préférences.",
      },
      {
        title: "Contact",
        body: `Pour toute question relative aux cookies ou au stockage local, contactez ${contact}.`,
      },
    ],
  },
  "politique-remboursement": {
    title: "Politique de remboursement",
    intro:
      "Les abonnements Kymia donnent accès à une plateforme numérique de formation. Cette politique explique comment demander de l’aide en cas de problème de paiement ou d’accès.",
    sections: [
      {
        title: "Avant le paiement",
        body: "Vérifiez la durée, le prix et les modalités d’activation de l’offre qui vous a été communiquée. Le paiement est traité selon les instructions du canal de vente utilisé. L’abonnement est activé après confirmation du paiement ; aucun renouvellement automatique n’est effectué sauf indication expresse au moment de l’achat.",
      },
      {
        title: "Demander un remboursement ou une correction",
        body: "Contactez Kymia en cas de double paiement, de montant erroné, d’abonnement non activé après paiement ou de difficulté technique empêchant durablement l’accès. Indiquez la date, le montant, le moyen de paiement et une preuve de transaction en masquant les informations financières sensibles. Kymia vérifiera la transaction et vous répondra sur la solution applicable, qui peut inclure l’activation, la correction ou le remboursement lorsque celui-ci est dû.",
      },
      {
        title: "Abonnement activé",
        body: "Une période d’abonnement déjà activée et utilisée n’est généralement pas remboursée au seul motif d’un changement d’avis ou d’une absence d’utilisation. Cette règle ne limite pas les droits impératifs dont vous pourriez bénéficier selon la loi applicable ni le traitement d’une erreur de facturation ou d’un défaut imputable à Kymia.",
      },
      {
        title: "Renouvellement anticipé",
        body: "Lorsque le renouvellement est validé avant l’expiration de l’abonnement en cours, Kymia peut ajouter sept jours offerts à la période prolongée. Cette offre n’est ni un paiement remboursable ni une valeur monétaire et reste soumise à la vérification du renouvellement.",
      },
      {
        title: "Nous contacter",
        body: `Pour toute demande : ${contact}. Indiquez l’adresse e-mail du compte et joignez les éléments utiles à la vérification du paiement.`,
      },
    ],
  },
};

export const Route = createFileRoute("/legal/$document")({ component: LegalDocumentPage });

function LegalDocumentPage() {
  const { document } = Route.useParams();
  const content = documents[document] ?? documents["mentions-legales"];
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-background to-secondary/40">
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-16">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour à Kymia
        </Link>
        <article className="mt-6 rounded-3xl border bg-card p-6 shadow-[var(--shadow-card)] sm:p-10">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-secondary text-primary">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h1 className="mt-5 font-serif text-3xl text-foreground sm:text-4xl">{content.title}</h1>
          <p className="mt-4 leading-7 text-muted-foreground">{content.intro}</p>
          <div className="mt-8 space-y-7">
            {content.sections.map((section) => (
              <section key={section.title}>
                <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                  <FileText className="h-4 w-4 shrink-0 text-primary" />
                  {section.title}
                </h2>
                <p className="mt-2 whitespace-pre-line leading-7 text-muted-foreground">
                  {section.body}
                </p>
              </section>
            ))}
          </div>
        </article>
      </main>
      <KymiaFooter />
    </div>
  );
}
