// Clinical concept normalization for record comparison.
// Recognizes common abbreviations, synonyms, and brand names so that "HTN" and "Hypertension"
// are compared as one condition, and "Zestril" and "lisinopril" as one medication.
// This is a curated starter vocabulary, not a full terminology service (RxNorm, SNOMED CT).

export const clinicalVocabularyVersion = "RENEW clinical vocabulary 1.0";

type Concept = { id: string; label: string; terms: readonly string[] };

const conditionConcepts: readonly Concept[] = [
  { id: "hypertension", label: "Hypertension", terms: ["hypertension", "htn", "high blood pressure", "essential hypertension", "elevated blood pressure", "hypertensive disorder"] },
  { id: "type-2-diabetes", label: "Type 2 diabetes", terms: ["type 2 diabetes", "type 2 diabetes mellitus", "type ii diabetes", "type ii diabetes mellitus", "diabetes mellitus type 2", "diabetes mellitus type ii", "diabetes type 2", "t2dm", "t2d", "dm2", "dm ii", "dm type 2", "niddm", "non-insulin-dependent diabetes"] },
  { id: "type-1-diabetes", label: "Type 1 diabetes", terms: ["type 1 diabetes", "type 1 diabetes mellitus", "type i diabetes", "diabetes mellitus type 1", "t1dm", "dm1", "iddm"] },
  { id: "diabetes", label: "Diabetes", terms: ["diabetes", "diabetes mellitus", "dm"] },
  { id: "opioid-use-disorder", label: "Opioid use disorder", terms: ["opioid use disorder", "oud", "opioid dependence", "opioid addiction", "opioid abuse", "opiate dependence", "opiate use disorder", "heroin use disorder"] },
  { id: "alcohol-use-disorder", label: "Alcohol use disorder", terms: ["alcohol use disorder", "aud", "alcohol dependence", "alcoholism", "alcohol abuse"] },
  { id: "hyperlipidemia", label: "Hyperlipidemia", terms: ["hyperlipidemia", "hld", "high cholesterol", "hypercholesterolemia", "dyslipidemia", "elevated cholesterol"] },
  { id: "chronic-kidney-disease", label: "Chronic kidney disease", terms: ["chronic kidney disease", "ckd", "chronic renal disease", "chronic renal insufficiency", "chronic renal failure"] },
  { id: "hiv", label: "HIV", terms: ["hiv", "hiv infection", "hiv disease", "human immunodeficiency virus", "hiv/aids", "aids"] },
  { id: "hepatitis-c", label: "Hepatitis C", terms: ["hepatitis c", "hep c", "hcv", "chronic hepatitis c", "hepatitis c virus infection"] },
  { id: "asthma", label: "Asthma", terms: ["asthma", "bronchial asthma", "reactive airway disease"] },
  { id: "copd", label: "COPD", terms: ["copd", "chronic obstructive pulmonary disease", "emphysema", "chronic bronchitis"] },
  { id: "heart-failure", label: "Heart failure", terms: ["heart failure", "chf", "congestive heart failure", "hfref", "hfpef"] },
  { id: "atrial-fibrillation", label: "Atrial fibrillation", terms: ["atrial fibrillation", "afib", "a-fib", "a fib", "af"] },
  { id: "coronary-artery-disease", label: "Coronary artery disease", terms: ["coronary artery disease", "cad", "ischemic heart disease", "coronary heart disease"] },
  { id: "depression", label: "Depression", terms: ["depression", "major depressive disorder", "mdd", "depressive disorder", "major depression"] },
  { id: "anxiety", label: "Anxiety disorder", terms: ["anxiety", "anxiety disorder", "generalized anxiety disorder", "gad"] },
  { id: "bipolar-disorder", label: "Bipolar disorder", terms: ["bipolar disorder", "bipolar", "bipolar affective disorder", "manic depression"] },
  { id: "schizophrenia", label: "Schizophrenia", terms: ["schizophrenia", "schizoaffective disorder"] },
  { id: "ptsd", label: "PTSD", terms: ["ptsd", "post-traumatic stress disorder", "posttraumatic stress disorder"] },
  { id: "seizure-disorder", label: "Seizure disorder", terms: ["seizure disorder", "epilepsy", "seizures"] },
  { id: "gerd", label: "GERD", terms: ["gerd", "gastroesophageal reflux disease", "acid reflux", "reflux"] },
  { id: "hypothyroidism", label: "Hypothyroidism", terms: ["hypothyroidism", "underactive thyroid", "low thyroid"] },
  { id: "obesity", label: "Obesity", terms: ["obesity", "morbid obesity"] },
];

type MedicationConcept = { generic: string; brands: readonly string[]; classes: readonly MedicationClass[] };

export type MedicationClass =
  | "ace-inhibitor" | "arb" | "beta-blocker" | "statin" | "ssri" | "snri" | "ppi" | "anticoagulant"
  | "insulin" | "moud" | "antiretroviral" | "antipsychotic" | "benzodiazepine" | "opioid" | "nsaid" | "sulfonylurea";

const medicationConcepts: readonly MedicationConcept[] = [
  { generic: "lisinopril", brands: ["zestril", "prinivil", "qbrelis"], classes: ["ace-inhibitor"] },
  { generic: "enalapril", brands: ["vasotec"], classes: ["ace-inhibitor"] },
  { generic: "benazepril", brands: ["lotensin"], classes: ["ace-inhibitor"] },
  { generic: "ramipril", brands: ["altace"], classes: ["ace-inhibitor"] },
  { generic: "quinapril", brands: ["accupril"], classes: ["ace-inhibitor"] },
  { generic: "losartan", brands: ["cozaar"], classes: ["arb"] },
  { generic: "valsartan", brands: ["diovan"], classes: ["arb"] },
  { generic: "irbesartan", brands: ["avapro"], classes: ["arb"] },
  { generic: "olmesartan", brands: ["benicar"], classes: ["arb"] },
  { generic: "telmisartan", brands: ["micardis"], classes: ["arb"] },
  { generic: "metoprolol", brands: ["lopressor", "toprol", "toprol xl", "metoprolol tartrate", "metoprolol succinate"], classes: ["beta-blocker"] },
  { generic: "atenolol", brands: ["tenormin"], classes: ["beta-blocker"] },
  { generic: "carvedilol", brands: ["coreg"], classes: ["beta-blocker"] },
  { generic: "propranolol", brands: ["inderal"], classes: ["beta-blocker"] },
  { generic: "amlodipine", brands: ["norvasc"], classes: [] },
  { generic: "hydrochlorothiazide", brands: ["hctz", "microzide"], classes: [] },
  { generic: "atorvastatin", brands: ["lipitor"], classes: ["statin"] },
  { generic: "simvastatin", brands: ["zocor"], classes: ["statin"] },
  { generic: "rosuvastatin", brands: ["crestor"], classes: ["statin"] },
  { generic: "pravastatin", brands: ["pravachol"], classes: ["statin"] },
  { generic: "metformin", brands: ["glucophage", "glucophage xr", "metformin er", "metformin xr"], classes: [] },
  { generic: "glipizide", brands: ["glucotrol"], classes: ["sulfonylurea"] },
  { generic: "glyburide", brands: ["diabeta", "micronase"], classes: ["sulfonylurea"] },
  { generic: "insulin glargine", brands: ["lantus", "basaglar", "toujeo", "semglee"], classes: ["insulin"] },
  { generic: "insulin lispro", brands: ["humalog", "admelog"], classes: ["insulin"] },
  { generic: "insulin aspart", brands: ["novolog", "fiasp"], classes: ["insulin"] },
  { generic: "insulin nph", brands: ["humulin n", "novolin n", "nph insulin", "insulin isophane"], classes: ["insulin"] },
  { generic: "insulin", brands: [], classes: ["insulin"] },
  { generic: "buprenorphine-naloxone", brands: ["suboxone", "zubsolv", "buprenorphine/naloxone", "buprenorphine and naloxone"], classes: ["moud"] },
  { generic: "buprenorphine", brands: ["subutex", "sublocade", "brixadi"], classes: ["moud"] },
  { generic: "methadone", brands: ["dolophine", "methadose"], classes: ["moud"] },
  { generic: "naltrexone", brands: ["vivitrol", "revia"], classes: ["moud"] },
  { generic: "warfarin", brands: ["coumadin", "jantoven"], classes: ["anticoagulant"] },
  { generic: "apixaban", brands: ["eliquis"], classes: ["anticoagulant"] },
  { generic: "rivaroxaban", brands: ["xarelto"], classes: ["anticoagulant"] },
  { generic: "dabigatran", brands: ["pradaxa"], classes: ["anticoagulant"] },
  { generic: "sertraline", brands: ["zoloft"], classes: ["ssri"] },
  { generic: "fluoxetine", brands: ["prozac"], classes: ["ssri"] },
  { generic: "citalopram", brands: ["celexa"], classes: ["ssri"] },
  { generic: "escitalopram", brands: ["lexapro"], classes: ["ssri"] },
  { generic: "paroxetine", brands: ["paxil"], classes: ["ssri"] },
  { generic: "duloxetine", brands: ["cymbalta"], classes: ["snri"] },
  { generic: "venlafaxine", brands: ["effexor", "effexor xr"], classes: ["snri"] },
  { generic: "omeprazole", brands: ["prilosec"], classes: ["ppi"] },
  { generic: "pantoprazole", brands: ["protonix"], classes: ["ppi"] },
  { generic: "esomeprazole", brands: ["nexium"], classes: ["ppi"] },
  { generic: "quetiapine", brands: ["seroquel"], classes: ["antipsychotic"] },
  { generic: "olanzapine", brands: ["zyprexa"], classes: ["antipsychotic"] },
  { generic: "risperidone", brands: ["risperdal"], classes: ["antipsychotic"] },
  { generic: "aripiprazole", brands: ["abilify"], classes: ["antipsychotic"] },
  { generic: "bictegravir-emtricitabine-tenofovir alafenamide", brands: ["biktarvy"], classes: ["antiretroviral"] },
  { generic: "dolutegravir", brands: ["tivicay"], classes: ["antiretroviral"] },
  { generic: "levothyroxine", brands: ["synthroid", "levoxyl", "unithroid"], classes: [] },
  { generic: "gabapentin", brands: ["neurontin"], classes: [] },
  { generic: "albuterol", brands: ["proair", "ventolin", "proventil"], classes: [] },
  { generic: "lorazepam", brands: ["ativan"], classes: ["benzodiazepine"] },
  { generic: "alprazolam", brands: ["xanax"], classes: ["benzodiazepine"] },
  { generic: "clonazepam", brands: ["klonopin"], classes: ["benzodiazepine"] },
  { generic: "diazepam", brands: ["valium"], classes: ["benzodiazepine"] },
  { generic: "oxycodone", brands: ["oxycontin", "roxicodone"], classes: ["opioid"] },
  { generic: "hydrocodone-acetaminophen", brands: ["norco", "vicodin"], classes: ["opioid"] },
  { generic: "ibuprofen", brands: ["advil", "motrin"], classes: ["nsaid"] },
  { generic: "naproxen", brands: ["aleve", "naprosyn"], classes: ["nsaid"] },
];

export const medicationClassLabels: Record<MedicationClass, string> = {
  "ace-inhibitor": "ACE inhibitor",
  arb: "angiotensin receptor blocker (ARB)",
  "beta-blocker": "beta blocker",
  statin: "statin",
  ssri: "SSRI antidepressant",
  snri: "SNRI antidepressant",
  ppi: "proton pump inhibitor",
  anticoagulant: "blood thinner (anticoagulant)",
  insulin: "insulin",
  moud: "medication for opioid use disorder",
  antiretroviral: "HIV medication",
  antipsychotic: "antipsychotic",
  benzodiazepine: "benzodiazepine",
  opioid: "opioid pain medication",
  nsaid: "NSAID pain reliever",
  sulfonylurea: "sulfonylurea",
};

function clean(text: string) {
  return text.normalize("NFKC").toLowerCase()
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/\([^()]*\)/g, " ")
    .replace(/[.;:,]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const conditionIndex = new Map<string, Concept>();
for (const concept of conditionConcepts) {
  for (const term of concept.terms) conditionIndex.set(term, concept);
}

/** The shared concept for a condition entry, or undefined when the wording is not in the vocabulary. */
export function findConditionConcept(text: string) {
  const wording = clean(text);
  const direct = conditionIndex.get(wording) ?? conditionIndex.get(wording.replace(/-/g, " "));
  if (direct) return { id: direct.id, label: direct.label };
  // Allow a recognized concept followed by a short qualifier, such as "Hypertension, controlled".
  const head = wording.split(/\s*(?:,| - | with | without | on | controlled| uncontrolled)\s*/)[0];
  const qualified = conditionIndex.get(head);
  return qualified && { id: qualified.id, label: qualified.label };
}

/** A comparison key for a condition: the concept id when recognized, otherwise the cleaned wording. */
export function conditionKey(text: string) {
  return findConditionConcept(text)?.id ?? clean(text);
}

const medicationIndex = new Map<string, MedicationConcept>();
for (const concept of medicationConcepts) {
  medicationIndex.set(concept.generic, concept);
  for (const brand of concept.brands) medicationIndex.set(brand, concept);
}

function medicationLookupForms(name: string) {
  const wording = clean(name).replace(/\s+(?:tablets?|tabs?|capsules?|caps?|er|xr|sr|dr|hcl|sodium|potassium|calcium)$/g, "");
  return [wording, wording.replace(/\s*[-/]\s*/g, "-"), wording.replace(/\s*[-/]\s*|\s+and\s+/g, "-"), wording.split(" ")[0]];
}

export function findMedicationConcept(name: string) {
  for (const form of medicationLookupForms(name)) {
    const concept = medicationIndex.get(form);
    if (concept) return concept;
  }
  return undefined;
}

/** A comparison key for a medication name: the generic name when recognized, otherwise the cleaned wording. */
export function medicationKey(name: string) {
  return findMedicationConcept(name)?.generic ?? clean(name);
}

export function medicationClasses(name: string): readonly MedicationClass[] {
  return findMedicationConcept(name)?.classes ?? [];
}
