/**
 * Multi-Language Client Clarification Portal Localization (Improvement 3A)
 *
 * Provides instant localized UI strings across 6 languages plus dynamic question/reading/brief
 * translation via Gemini (with deterministic phrase fallback) while keeping all provenance
 * anchors (question IDs, reading IDs, QUOTE/CLIENT/USER sources) tied to the original brief.
 */

export type PortalLang = "en" | "es" | "fr" | "de" | "hi" | "pt";

export const PORTAL_LANGUAGES: Array<{
  code: PortalLang;
  label: string;
  nativeLabel: string;
}> = [
  { code: "en", label: "English", nativeLabel: "English" },
  { code: "es", label: "Spanish", nativeLabel: "Español" },
  { code: "fr", label: "French", nativeLabel: "Français" },
  { code: "de", label: "German", nativeLabel: "Deutsch" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी" },
  { code: "pt", label: "Portuguese", nativeLabel: "Português" },
];

export interface PortalUiStrings {
  clientReviewBadge: string;
  live: string;
  livePaused: string;
  approveBrief: string;
  approving: string;
  youApproved: string;
  contradictionTitle: string;
  questionsTitle: string;
  questionsSubtitle: string;
  yourNamePlaceholder: string;
  possibleDisclaimer: string;
  tapClosestMeaning: string;
  otherPlaceholder: string;
  submit: string;
  confirmedReply: string;
  briefSummaryTitle: string;
  briefSummarySubtitle: string;
  milestonesTitle: string;
  approveMilestone: string;
  approved: string;
  scopeChangeTitle: string;
  scopeChangeSubtitle: string;
  translatedNotice: string;
  translating: string;
}

export const PORTAL_UI_COPY: Record<PortalLang, PortalUiStrings> = {
  en: {
    clientReviewBadge: "Client Review (No Account Needed)",
    live: "Live",
    livePaused: "Live updates paused",
    approveBrief: "Approve Final Brief",
    approving: "Approving...",
    youApproved: "You Approved",
    contradictionTitle: "Contradiction Flagged",
    questionsTitle: "Clarification Questions",
    questionsSubtitle:
      "Select one of the suggested choices or type your own answer. Your replies update the confirmed brief live.",
    yourNamePlaceholder: "Your name (optional)",
    possibleDisclaimer: "Possible reading, not a fact",
    tapClosestMeaning: "Tap the closest meaning for",
    otherPlaceholder: "Other: write your specific answer...",
    submit: "Submit",
    confirmedReply: "Confirmed reply",
    briefSummaryTitle: "Project Brief Summary (Read-Only)",
    briefSummarySubtitle:
      'Only confirmed facts and your replies appear as agreed items. Unsettled points read "To be confirmed". Clients cannot edit brief text directly.',
    milestonesTitle: "Delivery Milestones",
    approveMilestone: "Approve Milestone",
    approved: "Approved",
    scopeChangeTitle: "Scope Change Notes",
    scopeChangeSubtitle:
      "Post-sign-off additions flagged against the locked agreed scope.",
    translatedNotice:
      "Translated view — provenance & approvals remain anchored to the verified source brief.",
    translating: "Translating...",
  },
  es: {
    clientReviewBadge: "Revisión del Cliente (Sin Cuenta)",
    live: "En vivo",
    livePaused: "Actualizaciones en vivo pausadas",
    approveBrief: "Aprobar Brief Final",
    approving: "Aprobando...",
    youApproved: "Aprobado por ti",
    contradictionTitle: "Contradicción Detectada",
    questionsTitle: "Preguntas de Aclaración",
    questionsSubtitle:
      "Elige una opción sugerida o escribe tu propia respuesta. Tus respuestas actualizan el brief en vivo.",
    yourNamePlaceholder: "Tu nombre (opcional)",
    possibleDisclaimer: "Interpretación posible, no es un hecho",
    tapClosestMeaning: "Elige el significado más cercano para",
    otherPlaceholder: "Otro: escribe tu respuesta específica...",
    submit: "Enviar",
    confirmedReply: "Respuesta confirmada",
    briefSummaryTitle: "Resumen del Brief (Solo Lectura)",
    briefSummarySubtitle:
      'Solo aparecen hechos confirmados y tus respuestas. Los puntos abiertos indican "To be confirmed".',
    milestonesTitle: "Hitos de Entrega",
    approveMilestone: "Aprobar Hito",
    approved: "Aprobado",
    scopeChangeTitle: "Notas de Cambio de Alcance",
    scopeChangeSubtitle:
      "Adiciones posteriores a la firma comparadas con el alcance bloqueado.",
    translatedNotice:
      "Vista traducida: la procedencia y las aprobaciones siguen vinculadas al brief original verificado.",
    translating: "Traduciendo...",
  },
  fr: {
    clientReviewBadge: "Revue Client (Sans Compte)",
    live: "En direct",
    livePaused: "Mises à jour en pause",
    approveBrief: "Approuver le Brief Final",
    approving: "Approbation...",
    youApproved: "Approuvé par vous",
    contradictionTitle: "Contradiction Signalée",
    questionsTitle: "Questions de Clarification",
    questionsSubtitle:
      "Sélectionnez une option ou saisissez votre réponse. Vos réponses mettent à jour le brief en direct.",
    yourNamePlaceholder: "Votre nom (optionnel)",
    possibleDisclaimer: "Lecture possible, pas un fait",
    tapClosestMeaning: "Choisissez le sens le plus proche pour",
    otherPlaceholder: "Autre : saisissez votre réponse précise...",
    submit: "Envoyer",
    confirmedReply: "Réponse confirmée",
    briefSummaryTitle: "Résumé du Brief (Lecture Seule)",
    briefSummarySubtitle:
      'Seuls les faits confirmés et vos réponses apparaissent comme convenus.',
    milestonesTitle: "Jalons de Livraison",
    approveMilestone: "Approuver le Jalon",
    approved: "Approuvé",
    scopeChangeTitle: "Notes de Changement de Périmètre",
    scopeChangeSubtitle:
      "Ajouts après signature comparés au périmètre verrouillé.",
    translatedNotice:
      "Vue traduite — la traçabilité et les approbations restent ancrées au brief source vérifié.",
    translating: "Traduction...",
  },
  de: {
    clientReviewBadge: "Kundenprüfung (Ohne Konto)",
    live: "Live",
    livePaused: "Live-Updates pausiert",
    approveBrief: "Brief endgültig freigeben",
    approving: "Wird freigegeben...",
    youApproved: "Von Ihnen freigegeben",
    contradictionTitle: "Widerspruch erkannt",
    questionsTitle: "Klärungsfragen",
    questionsSubtitle:
      "Wählen Sie eine Option oder geben Sie eine eigene Antwort ein. Ihre Antworten aktualisieren das Brief live.",
    yourNamePlaceholder: "Ihr Name (optional)",
    possibleDisclaimer: "Mögliche Deutung, kein Fakt",
    tapClosestMeaning: "Wählen Sie die passendste Bedeutung für",
    otherPlaceholder: "Sonstiges: eigene Antwort eingeben...",
    submit: "Absenden",
    confirmedReply: "Bestätigte Antwort",
    briefSummaryTitle: "Projekt-Brief-Zusammenfassung (Schreibgeschützt)",
    briefSummarySubtitle:
      "Nur bestätigte Fakten und Ihre Antworten gelten als vereinbart.",
    milestonesTitle: "Liefer-Meilensteine",
    approveMilestone: "Meilenstein freigeben",
    approved: "Freigegeben",
    scopeChangeTitle: "Hinweise zu Umfangsänderungen",
    scopeChangeSubtitle:
      "Nachträgliche Ergänzungen im Vergleich zum freigegebenen Umfang.",
    translatedNotice:
      "Übersetzte Ansicht — Herkunftsnachweis und Freigaben bleiben am verifizierten Quell-Brief verankert.",
    translating: "Übersetzen...",
  },
  hi: {
    clientReviewBadge: "क्लाइंट समीक्षा (बिना अकाउंट)",
    live: "लाइव",
    livePaused: "लाइव अपडेट रुके हुए हैं",
    approveBrief: "अंतिम ब्रीफ स्वीकृत करें",
    approving: "स्वीकृत हो रहा है...",
    youApproved: "आपके द्वारा स्वीकृत",
    contradictionTitle: "विरोधाभास चिह्नित",
    questionsTitle: "स्पष्टीकरण प्रश्न",
    questionsSubtitle:
      "सुझाए गए विकल्प चुनें या अपना उत्तर लिखें। आपके उत्तर ब्रीफ को लाइव अपडेट करते हैं।",
    yourNamePlaceholder: "आपका नाम (वैकल्पिक)",
    possibleDisclaimer: "संभावित अर्थ, पुष्टि किया हुआ तथ्य नहीं",
    tapClosestMeaning: "सबसे उपयुक्त अर्थ चुनें:",
    otherPlaceholder: "अन्य: अपना सटीक उत्तर लिखें...",
    submit: "सबमिट करें",
    confirmedReply: "पुष्ट उत्तर",
    briefSummaryTitle: "प्रोजेक्ट ब्रीफ सारांश (केवल पढ़ने के लिए)",
    briefSummarySubtitle:
      "केवल पुष्ट किए गए तथ्य और आपके उत्तर ही सहमत विवरण के रूप में दिखते हैं।",
    milestonesTitle: "डिलीवरी माइलस्टोन",
    approveMilestone: "माइलस्टोन स्वीकृत करें",
    approved: "स्वीकृत",
    scopeChangeTitle: "स्कोप परिवर्तन नोट्स",
    scopeChangeSubtitle:
      "स्वीकृति के बाद जोड़े गए नए अनुरोध जिनका मिलान लॉक स्कोप से किया गया है।",
    translatedNotice:
      "अनुवादित दृश्य — सभी प्रमाण और स्वीकृतियां मूल सत्यापित ब्रीफ से जुड़ी रहती हैं।",
    translating: "अनुवाद हो रहा है...",
  },
  pt: {
    clientReviewBadge: "Revisão do Cliente (Sem Conta)",
    live: "Ao vivo",
    livePaused: "Atualizações ao vivo pausadas",
    approveBrief: "Aprovar Brief Final",
    approving: "Aprovando...",
    youApproved: "Aprovado por você",
    contradictionTitle: "Contradição Sinalizada",
    questionsTitle: "Perguntas de Esclarecimento",
    questionsSubtitle:
      "Selecione uma opção sugerida ou digite sua resposta. Suas respostas atualizam o brief ao vivo.",
    yourNamePlaceholder: "Seu nome (opcional)",
    possibleDisclaimer: "Leitura possível, não é um fato",
    tapClosestMeaning: "Toque no significado mais próximo para",
    otherPlaceholder: "Outro: escreva sua resposta específica...",
    submit: "Enviar",
    confirmedReply: "Resposta confirmada",
    briefSummaryTitle: "Resumo do Brief (Somente Leitura)",
    briefSummarySubtitle:
      "Apenas fatos confirmados e suas respostas aparecem como itens acordados.",
    milestonesTitle: "Marcos de Entrega",
    approveMilestone: "Aprovar Marco",
    approved: "Aprovado",
    scopeChangeTitle: "Notas de Mudança de Escopo",
    scopeChangeSubtitle:
      "Adições pós-aprovação comparadas ao escopo bloqueado.",
    translatedNotice:
      "Visualização traduzida — procedência e aprovações permanecem ancoradas ao brief original verificado.",
    translating: "Traduzindo...",
  },
};

export interface TranslatedPortalPayload {
  target_lang: PortalLang;
  provider: "gemini" | "fallback";
  questions: Record<
    string,
    {
      question_text: string;
      readings: Record<string, { label: string; description: string }>;
      one_tap_options: string[];
    }
  >;
  brief_lines: Record<string, string>;
}

const PHRASE_REPLACEMENTS: Record<Exclude<PortalLang, "en">, Array<[RegExp, string]>> = {
  es: [
    [/To be confirmed/gi, "Por confirmar"],
    [/What is the target launch date\??/gi, "¿Cuál es la fecha objetivo de lanzamiento?"],
    [/What is the fixed budget cap\??/gi, "¿Cuál es el presupuesto máximo fijo?"],
    [/Who will provide copy and photos\??/gi, "¿Quién proporcionará los textos y fotos?"],
    [/Which platform or stack should be used\??/gi, "¿Qué plataforma o tecnología se debe utilizar?"],
  ],
  fr: [
    [/To be confirmed/gi, "À confirmer"],
    [/What is the target launch date\??/gi, "Quelle est la date de lancement visée ?"],
    [/What is the fixed budget cap\??/gi, "Quel est le budget maximum fixé ?"],
    [/Who will provide copy and photos\??/gi, "Qui fournira les textes et les photos ?"],
  ],
  de: [
    [/To be confirmed/gi, "Noch zu bestätigen"],
    [/What is the target launch date\??/gi, "Was ist das gewünschte Startdatum?"],
    [/What is the fixed budget cap\??/gi, "Wie hoch ist das feste Maximalbudget?"],
    [/Who will provide copy and photos\??/gi, "Wer liefert Texte und Fotos?"],
  ],
  hi: [
    [/To be confirmed/gi, "पुष्टि की जानी है"],
    [/What is the target launch date\??/gi, "लक्षित लॉन्च तिथि क्या है?"],
    [/What is the fixed budget cap\??/gi, "निश्चित अधिकतम बजट क्या है?"],
  ],
  pt: [
    [/To be confirmed/gi, "A confirmar"],
    [/What is the target launch date\??/gi, "Qual é a data prevista de lançamento?"],
    [/What is the fixed budget cap\??/gi, "Qual é o orçamento máximo fixo?"],
  ],
};

function applyDeterministicTranslation(
  text: string,
  lang: Exclude<PortalLang, "en">
): string {
  let out = text;
  for (const [pattern, repl] of PHRASE_REPLACEMENTS[lang]) {
    out = out.replace(pattern, repl);
  }
  return out;
}

export async function translatePortalContent(params: {
  targetLang: PortalLang;
  questions: Array<{
    id: string;
    question_text: string;
    possible_readings?: Array<{ id: string; label: string; description: string }>;
    one_tap_options?: string[];
  }>;
  briefLines: Array<{ id: string; text: string }>;
}): Promise<TranslatedPortalPayload> {
  const { targetLang, questions, briefLines } = params;
  if (targetLang === "en") {
    return {
      target_lang: "en",
      provider: "fallback",
      questions: {},
      brief_lines: {},
    };
  }

  const fallbackPayload: TranslatedPortalPayload = {
    target_lang: targetLang,
    provider: "fallback",
    questions: Object.fromEntries(
      questions.map((q) => [
        q.id,
        {
          question_text: applyDeterministicTranslation(q.question_text, targetLang),
          readings: Object.fromEntries(
            (q.possible_readings || []).map((r) => [
              r.id,
              {
                label: applyDeterministicTranslation(r.label, targetLang),
                description: applyDeterministicTranslation(r.description, targetLang),
              },
            ])
          ),
          one_tap_options: (q.one_tap_options || []).map((opt) =>
            applyDeterministicTranslation(opt, targetLang)
          ),
        },
      ])
    ),
    brief_lines: Object.fromEntries(
      briefLines.map((l) => [l.id, applyDeterministicTranslation(l.text, targetLang)])
    ),
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("your-google-ai-studio")) {
    return fallbackPayload;
  }

  const langNames: Record<PortalLang, string> = {
    en: "English",
    es: "Spanish",
    fr: "French",
    de: "German",
    hi: "Hindi",
    pt: "Portuguese",
  };

  const inputBundle = {
    questions: questions.map((q) => ({
      id: q.id,
      question_text: q.question_text,
      readings: (q.possible_readings || []).map((r) => ({
        id: r.id,
        label: r.label,
        description: r.description,
      })),
      one_tap_options: q.one_tap_options || [],
    })),
    brief_lines: briefLines.map((l) => ({ id: l.id, text: l.text })),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const model = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: `You translate software project brief questions and summary lines into ${langNames[targetLang]}. Preserve all IDs, numbers, currencies, dates, and product names verbatim. Never invent facts. Return strict JSON matching: {"questions": {"<id>": {"question_text": "...", "readings": {"<rid>": {"label": "...", "description": "..."}}, "one_tap_options": ["..."]}}, "brief_lines": {"<id>": "..."}}`,
            },
          ],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: JSON.stringify(inputBundle) }],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) return fallbackPayload;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return fallbackPayload;
    const cleaned = raw.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned) as {
      questions?: TranslatedPortalPayload["questions"];
      brief_lines?: TranslatedPortalPayload["brief_lines"];
    };

    return {
      target_lang: targetLang,
      provider: "gemini",
      questions: parsed.questions || fallbackPayload.questions,
      brief_lines: parsed.brief_lines || fallbackPayload.brief_lines,
    };
  } catch {
    return fallbackPayload;
  } finally {
    clearTimeout(timer);
  }
}
