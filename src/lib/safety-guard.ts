// Stethy explains records and words; it never diagnoses or recommends treatment, and it points to 911 in an emergency.
// This check runs before any other answer. Definition questions ("What is a heart attack?") are not blocked:
// the emergency check needs a sign that it is happening to someone now ("I have", "my friend").

export type SafetyReply = { kind: "emergency" | "medical-advice"; lines: string[] };

export const noDiagnosisOrTreatment = "RENEW Health does not help diagnose or treat conditions. Please ask your healthcare provider.";
export const emergencyLine = "If this is an emergency, call 911 now.";

function normalize(question: string) {
  return question.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9'\s/-]/g, " ").replace(/\s+/g, " ").trim();
}

/** Signs that something is happening to a person now ("I'm having chest pain"), not a question about the past or a word. */
const happeningNow = /\b(?:i'm|im|i am|i have|i've got|ive got|i got|having|feel|feeling|hurts?|right now|just now|can't|cant|cannot|won't|isn't|is not|he's|she's|they're|he is|she is|they are|someone|somebody|friend|my (?:mom|dad|mother|father|son|daughter|husband|wife|partner|brother|sister|kid|child|baby|boyfriend|girlfriend|roommate|cellie))\b/;

/** "What is a stroke?" asks about a word, so it gets a definition, not an emergency reply. */
const onlyAWord = /^(?:what (?:is|are|does|do)|what's|whats|define|definition of|meaning of|explain)\b/;

const emergencies: readonly { pattern: RegExp; extra?: string; always?: true }[] = [
  { pattern: /\b(?:suicid\w*|kill (?:my ?self|themselves|himself|herself)|end (?:my|their) life|want to die|hurt (?:my ?self|themselves)|self[- ]harm)\b/,
    extra: "If you are thinking about suicide or hurting yourself, call or text 988 (the Suicide & Crisis Lifeline) any time. You can also call 911.", always: true },
  { pattern: /\b(?:overdos\w*|od'?d|o\.d\.|too many pills|took too much|not waking up|won't wake up|unresponsive)\b/,
    extra: "If someone may have overdosed, call 911 and give naloxone (Narcan) if you have it. Stay with them until help arrives.", always: true },
  { pattern: /\b(?:poison\w*|swallowed (?:bleach|chemicals?|cleaner))\b/,
    extra: "For a poisoning, you can also call Poison Help at 1-800-222-1222." },
  { pattern: /\b(?:chest pain|chest hurts|chest pressure|chest (?:is )?tight\w*|heart attack|can't breathe|cant breathe|cannot breathe|trouble breathing|hard to breathe|not breathing|stopped breathing|choking|stroke|face (?:is )?drooping|slurred speech|seizure|seizing|passed out|unconscious|fainted|severe bleeding|bleeding (?:a lot|heavily|won't stop)|throat (?:is )?(?:closing|swelling)|anaphyla\w*|coughing up blood|vomiting blood)\b/ },
  { pattern: /\b(?:emergency|call 911|ambulance)\b/, always: true },
];

const medicalAdvice: readonly RegExp[] = [
  // Treatment: what to take, stop, change, or do about a condition.
  /\bwhat (?:should|can|could|do) (?:i|we|he|she|they) (?:take|use|do|try|eat)\b/,
  /\bshould (?:i|we|he|she|they) (?:take|stop|start|quit|increase|decrease|lower|raise|double|skip|change|switch|keep taking|go off|come off|be taking)\b/,
  /\b(?:can|may) (?:i|we|he|she|they) (?:take|stop|skip|double|drink|mix|combine)\b/,
  /\bhow (?:do|can|should|could) (?:i|we|you|he|she|they) (?:treat|cure|fix|heal|get rid of|lower|reduce|raise|manage|control|bring down|get off)\b/,
  /\bhow (?:much|many|often) (?:should|can|do) (?:i|we|he|she|they) take\b/,
  /\b(?:what|which) (?:medicine|medication|meds|pill|pills|drug|dose|dosage) (?:should|can|do|would|is best)\b/,
  /\b(?:best|good|right|safe) (?:medicine|medication|meds|pill|drug|treatment|dose|dosage) for\b/,
  /\b(?:treat(?:ment)? for|treat (?:my|it|this|a|an|high|low)|cure(?: for)?|remed(?:y|ies) for|home remed\w*|(?:medicine|medication|meds|pills?|drug) (?:for|to (?:treat|lower|help|fix|cure)))\b/,
  /\bis it (?:safe|ok|okay|bad|dangerous) (?:to|for me to)\b/,
  /\b(?:prescribe|prescription for)\b/,
  // Diagnosis: what is wrong, or what a result or symptom means for this person.
  /\b(?:diagnos(?:e|is) me|can you diagnose|what'?s wrong with me|what is wrong with me|what do i have|what could (?:it|this) be|could (?:it|this) be|do you think i have|am i (?:sick|dying|ok|okay))\b/,
  /\bis (?:my|this|that|it) .*\b(?:bad|good|normal|okay|ok|dangerous|serious|too high|too low|safe|cancer|worrying|concerning)\b/,
  /\bshould i (?:be worried|worry|be concerned|see a doctor|go to the (?:er|hospital|emergency room))\b/,
  /\bi (?:have|feel|got|am having|keep getting)\b.*\b(?:what (?:is it|should|do|could)|why|is (?:it|this) )/,
];

/** Returns a safety reply when the question asks for a diagnosis, treatment advice, or describes an emergency. */
export function checkSafety(question: string): SafetyReply | undefined {
  const text = normalize(question);
  if (!text) return undefined;

  const aboutAWord = onlyAWord.test(text) && !/\b(?:i|i'm|im|my|me)\b/.test(text);
  if (!aboutAWord) {
    const now = happeningNow.test(text);
    const matched = emergencies.filter(({ pattern, always }) => (always || now) && pattern.test(text));
    if (matched.length) {
      return {
        kind: "emergency",
        lines: [emergencyLine, ...matched.flatMap(({ extra }) => extra ? [extra] : []), noDiagnosisOrTreatment],
      };
    }
  }

  if (medicalAdvice.some((pattern) => pattern.test(text))) {
    return {
      kind: "medical-advice",
      lines: [
        noDiagnosisOrTreatment,
        "I can help you get ready for that conversation: write this question down in Doctor Visit Prep so you remember to ask it.",
        "If you think this is an emergency, call 911.",
      ],
    };
  }
  return undefined;
}
