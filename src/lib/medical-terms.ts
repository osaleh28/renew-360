// A plain-language dictionary of medical terms and abbreviations that show up in medical records.
// Ask RENEW uses it to answer "What does HTN mean?" and "What is hypertension?" without an AI model.
// Definitions are general and short. They explain words, not what a result means for one person.

export type MedicalTerm = {
  /** The full term, as a patient would see it written out. */
  term: string;
  /** Abbreviations that stand for the term, as written in records. */
  abbreviations?: readonly string[];
  /** Other ways the same term is written. */
  aliases?: readonly string[];
  /** Brand names of a medicine. */
  brands?: readonly string[];
  /** The plain-language meaning, written to follow "<term> means …". */
  means: string;
  /** One optional sentence of extra context. */
  more?: string;
  /** "a" or "an" for things you can have or get, so the answer reads "A colonoscopy is …". */
  article?: "a" | "an";
  /** The term is plural ("Platelets"), so the answer reads "Platelets are …". */
  plural?: true;
  /** The full term is already plain English (BID → twice a day), so an abbreviation is answered in one line. */
  plain?: true;
};

export const medicalTermsVersion = "RENEW plain-language dictionary 1.0";

export const medicalTerms: readonly MedicalTerm[] = [
  // Conditions
  { term: "Hypertension", abbreviations: ["HTN"], aliases: ["essential hypertension"], means: "high blood pressure",
    more: "Over time, high blood pressure can strain the heart, kidneys, and blood vessels, which is why it is checked at most visits." },
  { term: "Hypotension", means: "low blood pressure", more: "It can cause dizziness or fainting, especially when standing up." },
  { term: "Type 2 diabetes", abbreviations: ["T2DM", "T2D", "DM2", "DM II", "NIDDM"], aliases: ["type 2 diabetes mellitus", "type ii diabetes"],
    means: "a long-term condition where the body does not use insulin well, so blood sugar runs too high",
    more: "It is usually managed with diet, exercise, and medicines such as metformin." },
  { term: "Type 1 diabetes", abbreviations: ["T1DM", "DM1", "IDDM"], aliases: ["type 1 diabetes mellitus"],
    means: "a condition where the body makes little or no insulin, so insulin must be taken every day" },
  { term: "Diabetes", abbreviations: ["DM"], aliases: ["diabetes mellitus"], means: "a condition where blood sugar stays too high",
    more: "Records usually say whether it is type 1 or type 2." },
  { term: "Hyperglycemia", means: "high blood sugar" },
  { term: "Hypoglycemia", means: "low blood sugar", more: "It can cause shakiness, sweating, or confusion and needs quick treatment with sugar." },
  { term: "Hyperlipidemia", abbreviations: ["HLD"], aliases: ["dyslipidemia", "hypercholesterolemia"], means: "high cholesterol or other fats in the blood",
    more: "It raises the risk of heart disease and stroke." },
  { term: "Opioid use disorder", abbreviations: ["OUD"], aliases: ["opioid dependence"],
    means: "a medical condition where a person has trouble controlling their use of opioids, such as heroin, fentanyl, or prescription pain pills",
    more: "It is treatable. Medicines such as buprenorphine or methadone lower the risk of overdose and death." },
  { term: "Alcohol use disorder", abbreviations: ["AUD"], means: "a medical condition where a person has trouble controlling their drinking" },
  { term: "Substance use disorder", abbreviations: ["SUD"], means: "a medical condition where a person has trouble controlling their use of alcohol or drugs" },
  { term: "Chronic kidney disease", abbreviations: ["CKD"], means: "kidneys that have been damaged and filter blood less well than they should, over months or years" },
  { term: "Chronic obstructive pulmonary disease", abbreviations: ["COPD"], means: "a long-term lung disease that makes it hard to breathe out, often from smoking" },
  { term: "Congestive heart failure", abbreviations: ["CHF", "HF"], aliases: ["heart failure"], means: "a heart that does not pump as strongly as it should, so fluid can build up in the body" },
  { term: "Coronary artery disease", abbreviations: ["CAD"], means: "narrowed blood vessels that supply the heart, which can lead to chest pain or a heart attack" },
  { term: "Atrial fibrillation", abbreviations: ["AFib", "A-fib"], means: "an irregular, often fast heartbeat that raises the risk of stroke",
    more: "Many people with AFib take a blood thinner to prevent stroke." },
  { term: "Myocardial infarction", abbreviations: ["MI", "STEMI", "NSTEMI"], aliases: ["heart attack"],
    means: "the medical name for a heart attack: part of the heart muscle is damaged because its blood supply is blocked",
    more: "STEMI and NSTEMI are two types, based on how the attack shows up on an EKG. Chest pain, shortness of breath, or sweating means call 911." },
  { term: "Cerebrovascular accident", abbreviations: ["CVA"], aliases: ["stroke"], means: "the medical name for a stroke: blood flow to part of the brain is blocked or a blood vessel bursts" },
  { term: "Gastroesophageal reflux disease", abbreviations: ["GERD"], aliases: ["acid reflux"], means: "stomach acid that often comes back up into the throat, causing heartburn" },
  { term: "Major depressive disorder", abbreviations: ["MDD"], aliases: ["depression"], means: "depression: a lasting low mood or loss of interest that affects daily life" },
  { term: "Generalized anxiety disorder", abbreviations: ["GAD"], means: "ongoing worry or anxiety that is hard to control and affects daily life" },
  { term: "Post-traumatic stress disorder", abbreviations: ["PTSD"], means: "a condition that can follow a frightening or harmful event, with flashbacks, nightmares, or feeling on edge" },
  { term: "Hepatitis C", abbreviations: ["HCV", "Hep C"], means: "a virus that infects the liver", more: "It can now be cured with pills taken for 8 to 12 weeks." },
  { term: "Human immunodeficiency virus", abbreviations: ["HIV"], means: "a virus that weakens the immune system", more: "Daily HIV medicine keeps it under control." },
  { term: "Arthritis", aliases: ["osteoarthritis"], means: "swelling and pain in the joints, often with stiffness" },
  { term: "Hypothyroidism", means: "an underactive thyroid gland, which can cause tiredness, weight gain, and feeling cold" },
  { term: "Asthma", means: "a long-term condition where the airways tighten and swell, making it hard to breathe" },
  { term: "Neuropathy", means: "nerve damage, often felt as numbness, tingling, or pain in the hands or feet" },
  { term: "Edema", means: "swelling caused by fluid building up in the body, often in the legs or ankles" },
  { term: "Tachycardia", means: "a heart rate that is faster than normal" },
  { term: "Bradycardia", means: "a heart rate that is slower than normal" },
  { term: "Anaphylaxis", means: "a severe, life-threatening allergic reaction that needs emergency treatment, often with an EpiPen" },
  { term: "Hives", aliases: ["urticaria"], means: "raised, itchy welts on the skin, often from an allergic reaction" },
  { term: "Chronic", means: "long-lasting, usually for months or years" },
  { term: "Acute", means: "sudden or short-term" },
  { term: "Benign", means: "not cancer and not harmful" },
  { term: "Malignant", means: "cancerous" },

  // Tests and measurements
  { term: "Blood pressure", abbreviations: ["BP"], means: "the force of blood against the walls of your blood vessels",
    more: "It is written as two numbers, like 120/80. Higher numbers mean more strain on the heart and vessels." },
  { term: "Heart rate", abbreviations: ["HR"], aliases: ["pulse"], means: "how many times your heart beats in a minute" },
  { term: "Respiratory rate", abbreviations: ["RR"], means: "how many breaths you take in a minute" },
  { term: "Oxygen saturation", abbreviations: ["SpO2", "O2 sat"], means: "how much oxygen your blood is carrying, shown as a percentage" },
  { term: "Body mass index", abbreviations: ["BMI"], means: "a number based on your height and weight that is used to estimate body fat" },
  { term: "Hemoglobin A1c", abbreviations: ["A1c", "HbA1c"], means: "a blood test that shows your average blood sugar over the past 2 to 3 months",
    more: "It is the main test used to track diabetes." },
  { term: "Creatinine", means: "a waste product in the blood that shows how well your kidneys are filtering" },
  { term: "Estimated glomerular filtration rate", abbreviations: ["eGFR", "GFR"], means: "a number that estimates how well your kidneys filter blood",
    more: "Lower numbers mean the kidneys are working less well." },
  { term: "Low-density lipoprotein", abbreviations: ["LDL"], aliases: ["LDL cholesterol"], means: "the \"bad\" cholesterol that can build up in blood vessels" },
  { term: "High-density lipoprotein", abbreviations: ["HDL"], aliases: ["HDL cholesterol"], means: "the \"good\" cholesterol that helps clear other cholesterol from the blood" },
  { term: "Complete blood count", abbreviations: ["CBC"], aliases: ["CBC with differential", "blood count"], article: "a",
    means: "a common blood test that counts your red blood cells, white blood cells, and platelets",
    more: "It can show anemia, infection, or problems with clotting." },
  { term: "Basic metabolic panel", abbreviations: ["BMP"], means: "a blood test that checks blood sugar, salts, and kidney function" },
  { term: "Comprehensive metabolic panel", abbreviations: ["CMP"], means: "a blood test that checks blood sugar, salts, kidney function, and liver function" },
  { term: "Thyroid-stimulating hormone", abbreviations: ["TSH"], means: "a blood test that shows how well your thyroid is working" },
  { term: "International normalized ratio", abbreviations: ["INR"], means: "a blood test that shows how fast your blood clots", more: "It is checked often for people taking warfarin." },
  // Heart
  { term: "Cardiologist", article: "a", means: "a doctor who specializes in the heart and blood vessels" },
  { term: "Arrhythmia", article: "an", aliases: ["dysrhythmia", "irregular heartbeat"], means: "a heartbeat that is too fast, too slow, or irregular" },
  { term: "Palpitations", plural: true, means: "the feeling that your heart is racing, pounding, fluttering, or skipping beats" },
  { term: "Angina", aliases: ["angina pectoris"], means: "chest pain or pressure that happens when the heart muscle is not getting enough blood",
    more: "It often comes on with activity and eases with rest or nitroglycerin. Chest pain that does not go away needs emergency care." },
  { term: "Chest pain", abbreviations: ["CP"], means: "pain, pressure, or tightness in the chest. It can come from the heart, lungs, muscles, or stomach",
    more: "Chest pain with shortness of breath, sweating, or pain spreading to the arm or jaw needs emergency care. Call 911." },
  { term: "Cardiac arrest", aliases: ["sudden cardiac arrest"], means: "when the heart suddenly stops pumping. It is different from a heart attack and needs CPR and an AED right away" },
  { term: "Cardiopulmonary resuscitation", abbreviations: ["CPR"], means: "chest compressions, sometimes with rescue breaths, that keep blood moving when the heart has stopped" },
  { term: "Automated external defibrillator", abbreviations: ["AED"], article: "an", means: "a portable device that can shock the heart back into a normal rhythm. It talks you through how to use it" },
  { term: "Atherosclerosis", aliases: ["hardening of the arteries", "plaque"], means: "a buildup of fat and cholesterol (plaque) inside the arteries that narrows them" },
  { term: "Cardiomyopathy", means: "a disease of the heart muscle that makes it harder for the heart to pump" },
  { term: "Ejection fraction", abbreviations: ["EF", "LVEF"], article: "an",
    means: "a measure of how much blood the heart pumps out with each beat, shown as a percentage",
    more: "About 50% to 70% is typical. A lower number can be a sign of heart failure." },
  { term: "Systolic blood pressure", aliases: ["systolic"], means: "the top number in a blood pressure reading: the pressure when the heart beats" },
  { term: "Diastolic blood pressure", aliases: ["diastolic"], means: "the bottom number in a blood pressure reading: the pressure when the heart rests between beats" },
  { term: "Normal sinus rhythm", abbreviations: ["NSR"], aliases: ["sinus rhythm"], article: "a", means: "a normal, regular heartbeat" },
  { term: "Premature ventricular contractions", abbreviations: ["PVCs", "PVC"], plural: true, means: "extra heartbeats that feel like a skipped or hard beat. They are common and often harmless" },
  { term: "Supraventricular tachycardia", abbreviations: ["SVT"], means: "episodes of a very fast heartbeat that start in the upper part of the heart" },
  { term: "Ventricular tachycardia", abbreviations: ["VT", "V-tach"], means: "a dangerously fast heartbeat that starts in the lower part of the heart" },
  { term: "Ventricular fibrillation", abbreviations: ["VF", "V-fib"], means: "a chaotic heartbeat where the heart quivers instead of pumping. It causes cardiac arrest and needs a shock right away" },
  { term: "Heart block", aliases: ["AV block"], means: "a problem with the heart's electrical signals that can make the heartbeat slow or skip", more: "Some types need a pacemaker." },
  { term: "Prolonged QT", aliases: ["long QT", "QT prolongation", "QTc prolongation"],
    means: "a pattern on an EKG that shows the heart takes longer than usual to recharge between beats",
    more: "It can raise the risk of a dangerous rhythm. Some medicines, including methadone and some antipsychotics, can cause it, so EKGs may be checked." },
  { term: "Left ventricular hypertrophy", abbreviations: ["LVH"], means: "a thickened main pumping chamber of the heart, often from years of high blood pressure" },
  { term: "Heart murmur", article: "a", aliases: ["murmur"], means: "an extra sound, like a whoosh, heard through a stethoscope as blood flows through the heart",
    more: "Many murmurs are harmless; some point to a valve problem and are checked with an echocardiogram." },
  { term: "Aortic stenosis", abbreviations: ["AS"], means: "a narrowed aortic valve that makes the heart work harder to pump blood out to the body" },
  { term: "Valve regurgitation", aliases: ["mitral regurgitation", "aortic regurgitation", "leaky valve"], means: "a heart valve that does not close tightly, so some blood leaks backward" },
  { term: "Mitral valve prolapse", abbreviations: ["MVP"], means: "a heart valve whose flaps bulge back slightly when it closes. It is common and usually harmless" },
  { term: "Pacemaker", article: "a", means: "a small device placed under the skin that sends signals to keep the heart from beating too slowly" },
  { term: "Implantable cardioverter-defibrillator", abbreviations: ["AICD"], aliases: ["implantable defibrillator", "ICD device"], article: "an",
    means: "a small device placed under the skin that watches the heartbeat and gives a shock to stop a dangerous rhythm" },
  { term: "Cardioversion", article: "a", means: "a procedure that uses a controlled shock or medicine to reset an irregular heartbeat, such as AFib, to a normal rhythm" },
  { term: "Ablation", article: "an", aliases: ["catheter ablation", "cardiac ablation"], means: "a procedure that uses heat or cold through a thin tube to scar the small area of the heart causing an irregular rhythm" },
  { term: "Holter monitor", article: "a", aliases: ["event monitor", "heart monitor", "Zio patch"], means: "a small, wearable device that records your heartbeat for one or more days to catch rhythm problems" },
  { term: "Cardiac rehabilitation", aliases: ["cardiac rehab"], means: "a supervised program of exercise and education that helps people recover after a heart attack, stent, or heart surgery" },
  { term: "Deep vein thrombosis", abbreviations: ["DVT"], aliases: ["blood clot in the leg"], means: "a blood clot in a deep vein, usually in the leg, that can cause swelling and pain",
    more: "It can break loose and travel to the lungs, so it needs treatment." },
  { term: "Pulmonary embolism", abbreviations: ["PE"], means: "a blood clot that has traveled to the lungs. It can cause sudden shortness of breath or chest pain and is an emergency" },
  { term: "Peripheral artery disease", abbreviations: ["PAD"], means: "narrowed arteries in the legs that can cause leg pain when walking" },
  { term: "Aortic aneurysm", abbreviations: ["AAA"], aliases: ["aneurysm", "abdominal aortic aneurysm"], article: "an",
    means: "a weak, bulging spot in the body's main artery that can burst if it grows too large" },
  { term: "Transient ischemic attack", abbreviations: ["TIA"], aliases: ["mini-stroke", "mini stroke"], article: "a",
    means: "a \"mini-stroke\": stroke symptoms that go away within minutes or hours", more: "It is a warning sign of a future stroke and needs prompt care." },

  // Common lab tests and results
  { term: "Cholesterol", means: "a waxy fat in the blood. Your body needs some, but too much can build up in blood vessels and raise the risk of heart attack and stroke",
    more: "A lipid panel measures it, split into LDL (\"bad\"), HDL (\"good\"), and triglycerides." },
  { term: "Total cholesterol", means: "all the cholesterol in your blood, LDL and HDL together" },
  { term: "Triglycerides", plural: true, aliases: ["TG"], means: "the most common type of fat in the blood", more: "High levels raise heart risk. Sugar, alcohol, and large meals can raise them." },
  { term: "Lipid panel", aliases: ["lipid profile", "cholesterol panel", "lipids"], article: "a",
    means: "a blood test that measures total cholesterol, LDL, HDL, and triglycerides", more: "You may be asked not to eat for 9 to 12 hours before it." },
  { term: "Hemoglobin", abbreviations: ["Hgb", "Hb"], means: "the protein in red blood cells that carries oxygen", more: "A low level is called anemia." },
  { term: "Hematocrit", abbreviations: ["Hct"], means: "the share of your blood made up of red blood cells" },
  { term: "Anemia", means: "having too few healthy red blood cells or too little hemoglobin, which can make you tired, weak, or short of breath" },
  { term: "White blood cells", plural: true, abbreviations: ["WBC"], aliases: ["white blood cell count", "white count"], means: "the cells that fight infection",
    more: "A high count can mean infection or inflammation; a low count can make infections more likely." },
  { term: "Red blood cells", plural: true, abbreviations: ["RBC"], aliases: ["red blood cell count"], means: "the cells that carry oxygen from the lungs to the rest of the body" },
  { term: "Platelets", plural: true, abbreviations: ["PLT"], aliases: ["platelet count"], means: "small blood cells that help your blood clot and stop bleeding" },
  { term: "Glucose", aliases: ["blood glucose", "blood sugar"], means: "the sugar in your blood, which your body uses for energy",
    more: "A fasting glucose is measured after not eating for at least 8 hours." },
  { term: "Fasting", means: "not eating or drinking anything except water for a set time, usually 8 to 12 hours, before a test" },
  { term: "Blood urea nitrogen", abbreviations: ["BUN"], means: "a waste product in the blood that, along with creatinine, shows how well your kidneys are working" },
  { term: "Sodium", abbreviations: ["Na"], means: "a salt in the blood that helps control fluid balance, nerves, and muscles" },
  { term: "Potassium", abbreviations: ["K"], means: "a mineral in the blood that helps your heart, nerves, and muscles work",
    more: "Levels that are too high or too low can affect the heart rhythm. Some blood pressure medicines raise it." },
  { term: "Chloride", abbreviations: ["Cl"], means: "a salt in the blood that works with sodium to keep fluids balanced" },
  { term: "Bicarbonate", abbreviations: ["CO2", "HCO3"], means: "a substance in the blood that keeps it from getting too acidic" },
  { term: "Calcium", abbreviations: ["Ca"], means: "a mineral needed for strong bones, and for the heart, muscles, and nerves to work" },
  { term: "Magnesium", means: "a mineral that helps the muscles, nerves, and heart rhythm" },
  { term: "Albumin", means: "a protein made by the liver that keeps fluid in the blood vessels", more: "In urine, it can be an early sign of kidney damage." },
  { term: "Urine albumin-to-creatinine ratio", abbreviations: ["UACR", "ACR"], aliases: ["microalbumin", "urine microalbumin"],
    means: "a urine test that checks for small amounts of protein, an early sign of kidney damage from diabetes or high blood pressure" },
  { term: "Liver function tests", plural: true, abbreviations: ["LFTs", "LFT"], aliases: ["liver panel", "hepatic panel"], means: "blood tests that show how well your liver is working" },
  { term: "Alanine aminotransferase", abbreviations: ["ALT", "SGPT"], means: "a liver enzyme. High levels can mean the liver is inflamed or damaged" },
  { term: "Aspartate aminotransferase", abbreviations: ["AST", "SGOT"], means: "an enzyme found mostly in the liver and muscles. High levels can mean liver or muscle damage" },
  { term: "Alkaline phosphatase", abbreviations: ["ALP", "Alk phos"], means: "an enzyme from the liver and bones. High levels can point to a liver or bone problem" },
  { term: "Bilirubin", means: "a yellow substance made when old red blood cells break down", more: "High levels can cause yellow skin or eyes (jaundice) and can point to a liver problem." },
  { term: "Urinalysis", abbreviations: ["UA"], aliases: ["urine test"], article: "a",
    means: "a test of your urine that can show infection, kidney problems, or high blood sugar" },
  { term: "Urine drug screen", abbreviations: ["UDS", "UTOX"], aliases: ["drug test", "urine toxicology", "tox screen"], article: "a",
    means: "a urine test that checks for certain drugs or medicines in your body" },
  { term: "Prothrombin time", abbreviations: ["PT/INR"], means: "a blood test that measures how long your blood takes to clot", more: "It is reported with the INR." },
  { term: "Troponin", means: "a protein released into the blood when the heart muscle is damaged", more: "It is checked to find out whether chest pain is a heart attack." },
  { term: "B-type natriuretic peptide", abbreviations: ["BNP", "NT-proBNP"], means: "a blood test that is often high when the heart is under strain, such as in heart failure" },
  { term: "C-reactive protein", abbreviations: ["CRP"], means: "a blood test that rises when there is inflammation or infection in the body" },
  { term: "Free T4", abbreviations: ["FT4"], aliases: ["thyroxine"], means: "the main thyroid hormone, measured to see how well the thyroid is working" },
  { term: "Vitamin D", aliases: ["25-hydroxy vitamin D", "vit D"], means: "a vitamin your body needs for strong bones", more: "Many people have low levels, especially with little time in the sun." },
  { term: "Vitamin B12", aliases: ["B12", "cobalamin"], means: "a vitamin needed for healthy nerves and red blood cells" },
  { term: "Ferritin", means: "a protein that stores iron. A low level usually means the body's iron stores are low" },
  { term: "Viral load", means: "a blood test that measures how much of a virus, such as HIV or hepatitis C, is in your blood",
    more: "For HIV, the goal is \"undetectable,\" which means the medicine is working." },
  { term: "CD4 count", abbreviations: ["CD4"], means: "a blood test that counts a type of white blood cell that HIV attacks. It shows how strong the immune system is" },
  { term: "Tuberculosis test", abbreviations: ["PPD", "TST", "QFT"], aliases: ["TB test", "QuantiFERON", "tuberculin skin test"], article: "a",
    means: "a skin or blood test that checks whether you have been infected with tuberculosis (TB)" },
  { term: "High: the result is above the lab's reference range", abbreviations: ["(H)"], plain: true, means: "a result above the lab's reference range",
    more: "A flagged result is worth asking about, but one result alone does not tell the whole story." },
  { term: "Low: the result is below the lab's reference range", abbreviations: ["(L)"], plain: true, means: "a result below the lab's reference range",
    more: "A flagged result is worth asking about, but one result alone does not tell the whole story." },
  { term: "Reference range", aliases: ["normal range", "typical range"], article: "a",
    means: "the range of results the lab expects for most healthy people. Results outside it are flagged high or low" },

  { term: "Electrocardiogram", abbreviations: ["EKG", "ECG"], article: "an", means: "a quick, painless test that records the heart's electrical activity",
    more: "Stickers are placed on your chest, arms, and legs for a few minutes. It can show an irregular rhythm, a past or current heart attack, or strain on the heart." },
  { term: "Chest X-ray", abbreviations: ["CXR"], means: "a picture of the chest that shows the lungs and heart" },

  // Medicines (brand names are listed so "What is Ozempic?" works)
  // Opioid and alcohol use disorder
  { term: "Buprenorphine-naloxone", aliases: ["buprenorphine/naloxone"], brands: ["Suboxone", "Zubsolv"],
    means: "a medicine for opioid use disorder. Buprenorphine eases cravings and withdrawal; naloxone is added to discourage misuse",
    more: "Running out suddenly can bring back withdrawal and raises the risk of overdose, so refills matter." },
  { term: "Buprenorphine", brands: ["Sublocade", "Brixadi", "Subutex"], means: "a medicine that treats opioid use disorder by easing cravings and withdrawal",
    more: "It comes as a film or tablet under the tongue, or as a monthly or weekly shot." },
  { term: "Naloxone", brands: ["Narcan"], means: "an emergency medicine that reverses an opioid overdose", more: "It comes as a nasal spray anyone can give." },
  { term: "Overdose", article: "an", aliases: ["OD"], means: "taking more of a drug or medicine than the body can handle, which can slow or stop breathing",
    more: "An opioid overdose is an emergency: call 911 and give naloxone (Narcan) if you have it. Risk is highest after time away from opioids, such as after release, because tolerance drops." },
  { term: "Methadone", means: "a daily medicine that treats opioid use disorder, usually given at a clinic" },
  { term: "Naltrexone", brands: ["Vivitrol", "Revia"], means: "a medicine that blocks the effects of opioids and reduces alcohol cravings",
    more: "It comes as a daily pill or a monthly shot. You must be off opioids for 7 to 10 days before starting it." },
  { term: "Acamprosate", means: "a medicine that helps people who have stopped drinking stay sober" },
  { term: "Nicotine replacement therapy", abbreviations: ["NRT"], aliases: ["nicotine patch", "nicotine gum", "nicotine lozenge"],
    means: "patches, gum, or lozenges that give a small amount of nicotine to ease cravings while quitting smoking" },

  // Diabetes
  { term: "Metformin", brands: ["Glucophage"], means: "a common pill that lowers blood sugar in type 2 diabetes",
    more: "It is usually taken with meals, which helps with its most common side effect, an upset stomach." },
  { term: "Insulin", means: "a hormone that lowers blood sugar, taken as a shot or through a pump",
    more: "Long-acting insulin works all day; rapid-acting insulin is taken with meals. Low blood sugar is the main risk, so it helps to carry a sugar source." },
  { term: "Insulin glargine", brands: ["Lantus", "Basaglar", "Toujeo", "Semglee"], aliases: ["long-acting insulin", "basal insulin"],
    means: "a long-acting insulin, usually taken once a day, that keeps blood sugar steady between meals and overnight" },
  { term: "Insulin lispro", brands: ["Humalog", "Admelog", "Lyumjev"], aliases: ["rapid-acting insulin", "mealtime insulin"],
    means: "a rapid-acting insulin taken just before meals to handle the sugar from food" },
  { term: "Insulin aspart", brands: ["Novolog", "Fiasp"], means: "a rapid-acting insulin taken just before meals to handle the sugar from food" },
  { term: "Glipizide", brands: ["Glucotrol"], means: "a pill that lowers blood sugar by making the body release more insulin", more: "It can cause low blood sugar, especially if you skip meals." },
  { term: "Glimepiride", brands: ["Amaryl"], means: "a pill that lowers blood sugar by making the body release more insulin", more: "It can cause low blood sugar, especially if you skip meals." },
  { term: "Sitagliptin", brands: ["Januvia"], means: "a pill that helps lower blood sugar after meals in type 2 diabetes" },
  { term: "Empagliflozin", brands: ["Jardiance"], means: "a diabetes pill that removes extra sugar through the urine", more: "It also helps protect the heart and kidneys." },
  { term: "Dapagliflozin", brands: ["Farxiga"], means: "a diabetes pill that removes extra sugar through the urine", more: "It also helps protect the heart and kidneys." },
  { term: "Semaglutide", brands: ["Ozempic", "Wegovy", "Rybelsus"], means: "a weekly shot (or daily pill) that lowers blood sugar and helps with weight loss",
    more: "It works like a natural gut hormone called GLP-1. Nausea is common at first." },
  { term: "Dulaglutide", brands: ["Trulicity"], means: "a weekly shot that lowers blood sugar in type 2 diabetes" },
  { term: "Liraglutide", brands: ["Victoza", "Saxenda"], means: "a daily shot that lowers blood sugar and can help with weight loss" },
  { term: "Tirzepatide", brands: ["Mounjaro", "Zepbound"], means: "a weekly shot that lowers blood sugar and helps with weight loss" },
  { term: "Glucometer", aliases: ["glucose meter", "blood glucose meter", "test strips", "lancets"], article: "a",
    means: "a small device that checks your blood sugar from a drop of blood, using test strips and lancets" },

  // Blood pressure and heart
  { term: "Lisinopril", brands: ["Prinivil", "Zestril"], means: "a blood pressure medicine (an ACE inhibitor) that also helps protect the kidneys",
    more: "A dry cough is a common side effect." },
  { term: "Enalapril", brands: ["Vasotec"], means: "a blood pressure medicine (an ACE inhibitor)" },
  { term: "Losartan", brands: ["Cozaar"], means: "a blood pressure medicine (an ARB) that also helps protect the kidneys",
    more: "Lisinopril and losartan are not usually taken together." },
  { term: "Valsartan", brands: ["Diovan"], means: "a blood pressure medicine (an ARB) that also helps protect the kidneys" },
  { term: "Amlodipine", brands: ["Norvasc"], means: "a blood pressure medicine (a calcium channel blocker) that relaxes blood vessels", more: "Ankle swelling is a common side effect." },
  { term: "Hydrochlorothiazide", abbreviations: ["HCTZ"], means: "a water pill (diuretic) that lowers blood pressure by helping the body get rid of extra salt and water" },
  { term: "Chlorthalidone", means: "a water pill (diuretic) that lowers blood pressure" },
  { term: "Furosemide", brands: ["Lasix"], means: "a strong water pill (diuretic) that removes extra fluid, often used for heart failure or swelling",
    more: "It makes you urinate more for a few hours, so it is usually taken in the morning." },
  { term: "Spironolactone", brands: ["Aldactone"], means: "a water pill that keeps potassium in the body, used for heart failure, high blood pressure, and fluid buildup" },
  { term: "Metoprolol", brands: ["Lopressor", "Toprol XL", "Toprol"], means: "a beta blocker: a medicine that slows the heart rate and lowers blood pressure",
    more: "It should not be stopped suddenly." },
  { term: "Carvedilol", brands: ["Coreg"], means: "a beta blocker used for heart failure and high blood pressure" },
  { term: "Atenolol", brands: ["Tenormin"], means: "a beta blocker that slows the heart rate and lowers blood pressure" },
  { term: "Hydralazine", means: "a blood pressure medicine that relaxes the blood vessels" },
  { term: "Clonidine", brands: ["Catapres"], means: "a blood pressure medicine that is also used to ease opioid withdrawal symptoms", more: "It should not be stopped suddenly." },
  { term: "Nitroglycerin", abbreviations: ["NTG"], brands: ["Nitrostat"], means: "a medicine placed under the tongue to quickly relieve chest pain (angina)" },

  // Cholesterol
  { term: "Atorvastatin", brands: ["Lipitor"], means: "a statin: a medicine that lowers cholesterol and the risk of heart attack and stroke" },
  { term: "Rosuvastatin", brands: ["Crestor"], means: "a statin: a medicine that lowers cholesterol and the risk of heart attack and stroke" },
  { term: "Simvastatin", brands: ["Zocor"], means: "a statin: a medicine that lowers cholesterol", more: "It is usually taken in the evening." },
  { term: "Pravastatin", brands: ["Pravachol"], means: "a statin: a medicine that lowers cholesterol" },

  // Blood thinners
  { term: "Warfarin", brands: ["Coumadin", "Jantoven"], means: "a blood thinner that prevents dangerous clots",
    more: "It needs regular INR blood tests, and some foods and medicines change how it works." },
  { term: "Apixaban", brands: ["Eliquis"], means: "a blood thinner that prevents clots and strokes, often used for atrial fibrillation", more: "Missing doses raises the risk of a clot." },
  { term: "Rivaroxaban", brands: ["Xarelto"], means: "a blood thinner that prevents clots and strokes" },
  { term: "Clopidogrel", brands: ["Plavix"], means: "a medicine that keeps platelets from sticking together, often taken after a heart stent" },
  { term: "Aspirin", abbreviations: ["ASA"], aliases: ["baby aspirin", "low-dose aspirin"], means: "a pain reliever that, in a low daily dose, also helps prevent heart attacks and strokes in some people" },

  // Mental health
  { term: "Sertraline", brands: ["Zoloft"], means: "an antidepressant (an SSRI) used for depression, anxiety, and PTSD", more: "It can take 4 to 6 weeks to work fully." },
  { term: "Fluoxetine", brands: ["Prozac"], means: "an antidepressant (an SSRI) used for depression and anxiety" },
  { term: "Escitalopram", brands: ["Lexapro"], means: "an antidepressant (an SSRI) used for depression and anxiety" },
  { term: "Citalopram", brands: ["Celexa"], means: "an antidepressant (an SSRI) used for depression and anxiety" },
  { term: "Bupropion", brands: ["Wellbutrin", "Zyban"], means: "an antidepressant that is also used to help people quit smoking" },
  { term: "Trazodone", brands: ["Desyrel"], means: "an antidepressant often used in low doses to help with sleep" },
  { term: "Mirtazapine", brands: ["Remeron"], means: "an antidepressant that can also improve sleep and appetite" },
  { term: "Quetiapine", brands: ["Seroquel"], means: "an antipsychotic used for schizophrenia, bipolar disorder, and sometimes depression" },
  { term: "Olanzapine", brands: ["Zyprexa"], means: "an antipsychotic used for schizophrenia and bipolar disorder", more: "Weight gain and higher blood sugar are common side effects." },
  { term: "Aripiprazole", brands: ["Abilify"], means: "an antipsychotic used for schizophrenia, bipolar disorder, and depression", more: "It also comes as a monthly shot." },
  { term: "Risperidone", brands: ["Risperdal"], means: "an antipsychotic used for schizophrenia and bipolar disorder" },
  { term: "Lithium", means: "a mood stabilizer for bipolar disorder", more: "It needs regular blood tests, because too much can be harmful." },
  { term: "Lamotrigine", brands: ["Lamictal"], means: "a medicine for seizures and bipolar disorder", more: "Call a clinician right away about any new rash." },
  { term: "Divalproex", brands: ["Depakote"], aliases: ["valproic acid", "valproate"], means: "a medicine for seizures, bipolar disorder, and migraines" },
  { term: "Hydroxyzine", brands: ["Vistaril", "Atarax"], means: "an antihistamine used for anxiety, itching, and sleep" },
  { term: "Buspirone", brands: ["Buspar"], means: "a daily medicine for anxiety that is not habit-forming" },

  // Pain
  { term: "Acetaminophen", abbreviations: ["APAP"], brands: ["Tylenol"], means: "a pain and fever reliever",
    more: "Taking too much can damage the liver, so check other medicines for acetaminophen too." },
  { term: "Ibuprofen", brands: ["Advil", "Motrin"], means: "a pain reliever (an NSAID) that also reduces swelling and fever" },
  { term: "Naproxen", brands: ["Aleve", "Naprosyn"], means: "a pain reliever (an NSAID) that also reduces swelling" },
  { term: "Gabapentin", brands: ["Neurontin"], means: "a medicine for nerve pain and seizures" },

  // Breathing, stomach, thyroid, infections
  { term: "Albuterol", brands: ["ProAir", "Ventolin", "Proventil"], aliases: ["rescue inhaler"], means: "a quick-relief inhaler that opens the airways during an asthma or COPD flare" },
  { term: "Fluticasone", brands: ["Flovent", "Flonase"], means: "a steroid inhaler or nose spray that calms swelling in the airways when used every day" },
  { term: "Montelukast", brands: ["Singulair"], means: "a daily pill that helps prevent asthma and allergy symptoms" },
  { term: "Omeprazole", brands: ["Prilosec"], means: "a medicine that lowers stomach acid, used for heartburn and ulcers" },
  { term: "Pantoprazole", brands: ["Protonix"], means: "a medicine that lowers stomach acid, used for heartburn and ulcers" },
  { term: "Levothyroxine", brands: ["Synthroid", "Levoxyl"], means: "a thyroid hormone pill for an underactive thyroid",
    more: "It is usually taken on an empty stomach in the morning." },
  { term: "Prednisone", means: "a steroid that calms inflammation, used for flares of asthma, COPD, and other conditions" },
  { term: "Amoxicillin", means: "a common antibiotic in the penicillin family", more: "People with a penicillin allergy usually should not take it." },
  { term: "Cephalexin", brands: ["Keflex"], means: "an antibiotic often used for skin and urinary infections" },
  { term: "Azithromycin", brands: ["Zithromax", "Z-Pak"], means: "an antibiotic often used for lung and sexually transmitted infections" },
  { term: "Bictegravir/emtricitabine/tenofovir alafenamide", brands: ["Biktarvy"], means: "a once-a-day pill that treats HIV" },
  { term: "Emtricitabine/tenofovir", brands: ["Truvada", "Descovy"], aliases: ["PrEP"], means: "a pill that treats HIV and, taken daily, prevents HIV (PrEP)" },

  // Drug families and medicine words
  { term: "ACE inhibitor", article: "an", aliases: ["ACEi"], means: "a type of blood pressure medicine, such as lisinopril, that also protects the kidneys" },
  { term: "Angiotensin receptor blocker", abbreviations: ["ARB"], article: "an", means: "a type of blood pressure medicine, such as losartan, that also protects the kidneys" },
  { term: "Beta blocker", article: "a", means: "a type of medicine, such as metoprolol, that slows the heart rate and lowers blood pressure" },
  { term: "Calcium channel blocker", abbreviations: ["CCB"], article: "a", means: "a type of medicine, such as amlodipine, that relaxes blood vessels to lower blood pressure" },
  { term: "Diuretic", article: "a", aliases: ["water pill"], means: "a medicine that helps the body get rid of extra salt and water through urine" },
  { term: "Statin", article: "a", means: "a type of medicine, such as atorvastatin, that lowers cholesterol" },
  { term: "Anticoagulant", article: "an", aliases: ["blood thinner"], means: "a medicine that makes blood slower to clot, to prevent dangerous clots" },
  { term: "Selective serotonin reuptake inhibitor", abbreviations: ["SSRI"], article: "a", means: "a common type of antidepressant, such as sertraline or fluoxetine" },
  { term: "Antidepressant", article: "an", means: "a medicine for depression, and often for anxiety too" },
  { term: "Antipsychotic", article: "an", means: "a medicine for schizophrenia, bipolar disorder, and some other mental health conditions" },
  { term: "Antibiotic", article: "an", means: "a medicine that kills or stops bacteria", more: "Antibiotics do not work on viruses like colds or the flu." },
  { term: "Nonsteroidal anti-inflammatory drug", abbreviations: ["NSAID"], article: "a", means: "a pain reliever that also reduces swelling, such as ibuprofen or naproxen",
    more: "NSAIDs can be hard on the kidneys and stomach, and can raise blood pressure." },
  { term: "Opioid", article: "an", means: "a strong pain medicine, such as oxycodone or morphine, or a drug such as heroin or fentanyl",
    more: "Opioids can be addictive and can slow breathing. Naloxone reverses an overdose." },
  { term: "Benzodiazepine", article: "a", aliases: ["benzo"], means: "a medicine for anxiety, panic, or seizures, such as lorazepam or alprazolam",
    more: "Taking it with opioids or alcohol can slow breathing dangerously." },
  { term: "GLP-1 medicine", article: "a", aliases: ["GLP-1", "GLP-1 agonist"], means: "a type of diabetes and weight-loss medicine, such as Ozempic or Trulicity" },
  { term: "SGLT2 inhibitor", article: "an", aliases: ["SGLT2"], means: "a type of diabetes pill, such as Jardiance or Farxiga, that removes sugar through the urine and protects the heart and kidneys" },
  { term: "Medication-assisted treatment", abbreviations: ["MAT", "MOUD"], aliases: ["medications for opioid use disorder"],
    means: "treating opioid use disorder with medicines such as buprenorphine, methadone, or naltrexone, often along with counseling" },
  { term: "Generic", means: "a medicine sold under its chemical name instead of a brand name. It works the same and usually costs less" },
  { term: "Brand name", article: "a", means: "the name a company gives a medicine, such as Lipitor for atorvastatin" },
  { term: "Over-the-counter", abbreviations: ["OTC"], means: "sold without a prescription" },
  { term: "Refill", article: "a", means: "getting more of a prescription without a new visit, if the prescriber allowed refills" },
  { term: "Extended-release", abbreviations: ["XR", "XL", "SR", "ER tablet"], means: "made to release medicine slowly over the day", more: "Do not crush or split it unless a pharmacist says it is safe." },
  { term: "Side effect", article: "a", means: "an unwanted effect of a medicine, such as nausea or sleepiness" },

  // How medicines are taken
  { term: "Twice a day", plain: true, abbreviations: ["BID", "b.i.d."], means: "take it two times a day" },
  { term: "Three times a day", plain: true, abbreviations: ["TID", "t.i.d."], means: "take it three times a day" },
  { term: "Four times a day", plain: true, abbreviations: ["QID", "q.i.d."], means: "take it four times a day" },
  { term: "Once a day", plain: true, abbreviations: ["QD"], means: "take it one time a day" },
  { term: "At bedtime", plain: true, abbreviations: ["QHS", "HS"], means: "take it at bedtime" },
  { term: "As needed", plain: true, abbreviations: ["PRN", "p.r.n."], means: "take it only when you need it, not on a schedule" },
  { term: "By mouth", plain: true, abbreviations: ["PO", "p.o."], means: "swallow it" },
  { term: "Sublingual", abbreviations: ["SL"], means: "placed under the tongue to dissolve" },
  { term: "Intravenous", abbreviations: ["IV"], means: "given through a needle or tube into a vein" },
  { term: "Intramuscular", abbreviations: ["IM"], means: "given as a shot into a muscle" },
  { term: "Subcutaneous", abbreviations: ["SubQ", "SC"], means: "given as a shot just under the skin" },
  { term: "Milligram", abbreviations: ["mg"], means: "a unit of weight used for medicine doses (one thousandth of a gram)" },
  { term: "Microgram", abbreviations: ["mcg"], means: "a very small unit of weight used for medicine doses (one thousandth of a milligram)" },

  // Procedures, scans, and screening tests
  { term: "Colonoscopy", article: "a", means: "a test where a doctor uses a thin, flexible tube with a camera to look inside the large intestine (colon)",
    more: "It screens for colon cancer and can remove growths called polyps. You take a strong laxative the day before to empty the colon, and you are usually sedated." },
  { term: "Polyp", article: "a", means: "a small growth on the inside lining of an organ, such as the colon", more: "Most are not cancer, but some can turn into cancer, so they are often removed." },
  { term: "Polypectomy", article: "a", means: "removing a polyp, often during a colonoscopy" },
  { term: "Upper endoscopy", article: "an", abbreviations: ["EGD"], aliases: ["esophagogastroduodenoscopy", "endoscopy"],
    means: "a test where a doctor passes a thin tube with a camera through the mouth to look at the throat, stomach, and start of the small intestine" },
  { term: "Pap smear", article: "a", aliases: ["Pap test", "Papanicolaou test", "Pap"], means: "a screening test that collects cells from the cervix to check for changes that could lead to cervical cancer",
    more: "It is done during a pelvic exam and takes only a few minutes. It is often done together with an HPV test." },
  { term: "Human papillomavirus", abbreviations: ["HPV"], means: "a common virus spread through sexual contact", more: "Some types can cause cervical and other cancers. A vaccine protects against it." },
  { term: "Pelvic exam", article: "a", means: "an exam of a woman's reproductive organs, often done with a Pap smear" },
  { term: "Mammogram", article: "a", aliases: ["mammography"], means: "an X-ray of the breasts used to find breast cancer early" },
  { term: "Prostate-specific antigen test", article: "a", abbreviations: ["PSA"], aliases: ["psa test"], means: "a blood test used to screen for prostate problems, including prostate cancer" },
  { term: "Biopsy", article: "a", means: "taking a small piece of tissue so it can be checked under a microscope, often to look for cancer" },
  { term: "Computed tomography scan", article: "a", abbreviations: ["CT", "CAT scan"], aliases: ["CT scan", "CAT scan"], means: "a scan that uses X-rays and a computer to make detailed pictures of the inside of the body" },
  { term: "Magnetic resonance imaging", abbreviations: ["MRI"], aliases: ["MRI scan"], means: "a scan that uses a strong magnet and radio waves to make detailed pictures, especially of soft tissue like the brain, joints, and organs" },
  { term: "Ultrasound", article: "an", aliases: ["sonogram"], means: "a scan that uses sound waves to make pictures of the inside of the body, with no radiation" },
  { term: "Echocardiogram", article: "an", abbreviations: ["Echo", "TTE"], means: "an ultrasound of the heart that shows how well it pumps and how the valves work" },
  { term: "Stress test", article: "a", means: "a test that checks how the heart works during exercise, or with a medicine that makes the heart work harder" },
  { term: "Cardiac catheterization", article: "a", aliases: ["heart cath", "cardiac cath"], means: "a procedure where a thin tube is threaded through a blood vessel to the heart to look for blocked arteries" },
  { term: "Angioplasty", article: "an", abbreviations: ["PCI"], aliases: ["percutaneous coronary intervention"], means: "a procedure that opens a blocked heart artery with a small balloon, often leaving a stent in place" },
  { term: "Stent", article: "a", aliases: ["coronary stent", "drug-eluting stent", "DES"], means: "a small mesh tube placed inside a blood vessel to keep it open",
    more: "After a heart stent, people usually take blood thinners such as aspirin and clopidogrel. Stopping them early can cause a dangerous clot in the stent." },
  { term: "Coronary artery bypass graft", article: "a", abbreviations: ["CABG"], aliases: ["bypass surgery", "heart bypass"],
    means: "open-heart surgery that uses a blood vessel from another part of the body to route blood around a blocked heart artery" },
  { term: "Appendectomy", article: "an", means: "surgery to remove the appendix" },
  { term: "Cholecystectomy", article: "a", aliases: ["gallbladder removal"], means: "surgery to remove the gallbladder" },
  { term: "Hysterectomy", article: "a", means: "surgery to remove the uterus (womb)" },
  { term: "Tonsillectomy", article: "a", means: "surgery to remove the tonsils" },
  { term: "Mastectomy", article: "a", means: "surgery to remove all or part of a breast, usually to treat breast cancer" },
  { term: "Lumpectomy", article: "a", means: "surgery to remove a lump from the breast while keeping the rest of the breast" },
  { term: "Colostomy", article: "a", means: "surgery that brings the end of the colon through an opening in the belly, so stool collects in a bag outside the body",
    more: "It can be temporary or permanent." },
  { term: "Hernia repair", article: "a", aliases: ["herniorrhaphy", "hernioplasty"], means: "surgery to push bulging tissue back into place and strengthen the weak spot it came through" },
  { term: "Cesarean section", article: "a", abbreviations: ["C-section"], aliases: ["cesarean", "caesarean section"], means: "a way of delivering a baby through a cut in the belly and uterus" },
  { term: "Total knee replacement", article: "a", abbreviations: ["TKA", "TKR"], aliases: ["knee replacement", "total knee arthroplasty"], means: "surgery that replaces a damaged knee joint with an artificial one" },
  { term: "Total hip replacement", article: "a", abbreviations: ["THA", "THR"], aliases: ["hip replacement", "total hip arthroplasty"], means: "surgery that replaces a damaged hip joint with an artificial one" },
  { term: "Arthroscopy", article: "an", means: "surgery through small cuts that uses a tiny camera to look inside and repair a joint, such as the knee or shoulder" },
  { term: "Laparoscopy", article: "a", aliases: ["laparoscopic surgery"], means: "surgery through a few small cuts in the belly using a thin camera, instead of one large cut" },
  { term: "Cataract surgery", means: "surgery that replaces the cloudy lens of the eye with a clear artificial lens" },
  { term: "Dialysis", aliases: ["hemodialysis"], means: "a treatment that filters waste and extra fluid from the blood when the kidneys can no longer do it",
    more: "Hemodialysis is usually done at a center three times a week." },
  { term: "Vasectomy", article: "a", means: "a minor surgery that cuts or blocks the tubes that carry sperm, as permanent birth control" },
  { term: "Tubal ligation", article: "a", aliases: ["tubes tied"], means: "surgery that closes or blocks the fallopian tubes, as permanent birth control" },

  // Vaccines and the illnesses they prevent
  { term: "Vaccine", article: "a", aliases: ["vaccination", "immunization", "shot"],
    means: "a medicine, usually a shot, that teaches your immune system to fight an illness before you catch it" },
  { term: "Flu shot", article: "a", aliases: ["influenza vaccine", "flu vaccine", "seasonal flu vaccine"], brands: ["Fluzone", "Flucelvax", "FluMist"],
    means: "a yearly vaccine that protects against the flu", more: "The flu virus changes each year, so a new shot is recommended every fall." },
  { term: "Influenza", aliases: ["flu", "the flu"], means: "a contagious virus that causes fever, cough, body aches, and tiredness",
    more: "It can be serious for older adults and people with long-term conditions. A yearly flu shot lowers the risk." },
  { term: "COVID-19 vaccine", article: "a", aliases: ["COVID vaccine", "COVID shot", "COVID booster", "COVID-19 booster"], brands: ["Comirnaty", "Spikevax", "Novavax"],
    means: "a vaccine that lowers the chance of serious illness from COVID-19", more: "Updated versions are usually offered once a year." },
  { term: "COVID-19", aliases: ["COVID", "coronavirus"], means: "an illness caused by a coronavirus that can affect the lungs and other organs" },
  { term: "Tetanus and diphtheria vaccine", abbreviations: ["Td"], aliases: ["tetanus shot", "tetanus booster"], article: "a",
    means: "a booster shot that protects against tetanus and diphtheria", more: "Adults need a tetanus booster (Td or Tdap) every 10 years, or sooner after a deep or dirty wound." },
  { term: "Tetanus", aliases: ["lockjaw"], means: "a serious infection from bacteria that enter through a cut or wound, causing painful muscle stiffness" },
  { term: "Pertussis", aliases: ["whooping cough"], means: "whooping cough: a contagious infection that causes long, hard coughing fits", more: "It is most dangerous for babies." },
  { term: "DTaP", means: "the childhood version of the tetanus, diphtheria, and whooping cough vaccine" },
  { term: "Measles, mumps, and rubella vaccine", abbreviations: ["MMR", "MMRV"], article: "a",
    means: "a vaccine that protects against measles, mumps, and rubella", more: "Most people get two doses in childhood. Adults without proof of immunity may need it." },
  { term: "Measles", means: "a very contagious virus that causes fever and a rash and can lead to serious complications" },
  { term: "Varicella vaccine", aliases: ["chickenpox vaccine", "varicella"], brands: ["Varivax"], article: "a",
    means: "a vaccine that protects against chickenpox", more: "Adults who never had chickenpox or the vaccine usually need two doses." },
  { term: "Shingles vaccine", aliases: ["zoster vaccine", "recombinant zoster vaccine", "RZV"], brands: ["Shingrix"], article: "a",
    means: "a vaccine that protects against shingles", more: "It is recommended for adults 50 and older, given as 2 doses a few months apart." },
  { term: "Shingles", aliases: ["herpes zoster", "zoster"], means: "a painful, blistering rash caused when the chickenpox virus wakes up again years later" },
  { term: "Pneumococcal vaccine", aliases: ["pneumonia vaccine", "pneumonia shot", "PCV20", "PCV21", "PCV15", "PPSV23"], brands: ["Prevnar 20", "Prevnar", "Capvaxive", "Vaxneuvance", "Pneumovax 23", "Pneumovax"],
    article: "a", means: "a vaccine that protects against pneumococcal bacteria, a common cause of pneumonia, meningitis, and blood infections",
    more: "It is recommended for adults 50 and older, and for younger adults with some conditions such as diabetes, lung disease, or HIV." },
  { term: "Pneumonia", means: "an infection of the lungs that causes cough, fever, and trouble breathing" },
  { term: "Hepatitis B vaccine", aliases: ["hep b vaccine", "HepB"], brands: ["Heplisav-B", "Engerix-B", "Recombivax HB", "PreHevbrio"], article: "a",
    means: "a vaccine that protects against hepatitis B, a virus that can damage the liver", more: "It is given as 2 or 3 shots, depending on the brand." },
  { term: "Hepatitis B", abbreviations: ["HBV"], aliases: ["hep b"], means: "a virus that infects the liver and can cause long-term liver damage",
    more: "It spreads through blood and sexual contact. A vaccine prevents it." },
  { term: "Hepatitis A vaccine", aliases: ["hep a vaccine", "HepA"], brands: ["Havrix", "Vaqta"], article: "a", means: "a vaccine that protects against hepatitis A, a liver infection spread through food, water, or close contact" },
  { term: "Hepatitis A and B vaccine", brands: ["Twinrix"], article: "a", means: "a combined vaccine that protects against both hepatitis A and hepatitis B" },
  { term: "HPV vaccine", article: "an", aliases: ["human papillomavirus vaccine"], brands: ["Gardasil 9", "Gardasil"],
    means: "a vaccine that protects against the types of HPV that cause most cervical and other cancers", more: "It is recommended through age 26, and some adults up to 45 can get it after talking with a clinician." },
  { term: "RSV vaccine", article: "an", brands: ["Arexvy", "Abrysvo", "mResvia"],
    means: "a vaccine that protects against respiratory syncytial virus (RSV), which can cause serious lung infections in older adults", more: "It is recommended once for adults 75 and older, and for some adults 50 to 74." },
  { term: "Meningococcal vaccine", aliases: ["meningitis vaccine", "MenACWY", "MenB"], brands: ["Menveo", "MenQuadfi", "Bexsero", "Trumenba", "Penbraya"], article: "a",
    means: "a vaccine that protects against bacteria that cause meningitis, a dangerous infection of the lining of the brain and spinal cord" },
  { term: "Polio vaccine", abbreviations: ["IPV"], article: "a", means: "a vaccine that protects against polio, usually given in childhood" },
  { term: "Booster", article: "a", aliases: ["booster shot", "booster dose"], means: "an extra dose of a vaccine that renews your protection after it fades" },
  { term: "Vaccine series", article: "a", aliases: ["series"], means: "a set of doses of the same vaccine given over weeks or months. You need all of them for full protection" },
  { term: "Titer", article: "a", aliases: ["antibody titer", "titre"], means: "a blood test that checks whether you are already protected against an illness, such as hepatitis B or measles" },
  { term: "Immunization record", article: "an", aliases: ["vaccine record", "vaccination record", "shot record", "vaccine card"],
    means: "a list of the vaccines you have had and when", more: "Your state's immunization registry may have a copy if you lost yours." },
  { term: "Up to date", aliases: ["up-to-date"], means: "you have had every vaccine dose currently recommended for your age and health" },

  // Words used in records
  { term: "No known drug allergies", abbreviations: ["NKDA"], means: "the patient has no known allergies to any medicine" },
  { term: "No known allergies", abbreviations: ["NKA"], means: "the patient has no known allergies of any kind" },
  { term: "Past medical history", abbreviations: ["PMH"], means: "a list of the health conditions you have had before" },
  { term: "History", abbreviations: ["Hx"], means: "the background of a health problem" },
  { term: "Diagnosis", abbreviations: ["Dx"], means: "the name of the health condition a clinician has identified" },
  { term: "Prescription", abbreviations: ["Rx"], means: "a medicine ordered by a clinician" },
  { term: "Treatment", abbreviations: ["Tx"], means: "the care given for a health problem" },
  { term: "Symptoms", abbreviations: ["Sx"], means: "what you feel or notice, such as pain or dizziness" },
  { term: "Follow-up", abbreviations: ["F/U", "FU"], aliases: ["follow up"], means: "a later visit or check to see how you are doing" },
  { term: "Primary care provider", abbreviations: ["PCP"], means: "your main doctor, nurse practitioner, or physician assistant for everyday care" },
  { term: "Emergency department", abbreviations: ["ED", "ER"], means: "the hospital emergency room" },
  { term: "Shortness of breath", abbreviations: ["SOB"], means: "trouble breathing or feeling like you cannot get enough air" },
  { term: "Status post", abbreviations: ["s/p"], means: "after; used for a past surgery or event, as in \"s/p appendectomy\"" },
  { term: "Complains of", abbreviations: ["c/o"], means: "the symptom the patient reported" },
  { term: "Within normal limits", abbreviations: ["WNL"], means: "the result is in the normal range" },
  { term: "Tetanus, diphtheria, and pertussis vaccine", abbreviations: ["Tdap"], article: "a", means: "a vaccine that protects against tetanus, diphtheria, and whooping cough",
    more: "Adults usually get a booster every 10 years." },
  { term: "Discharge summary", means: "a document written when you leave a hospital or facility that lists your diagnoses, medicines, and follow-up plans" },
  { term: "Intake", aliases: ["intake assessment"], means: "the first health check when you arrive at a new facility or clinic" },
  { term: "Medication reconciliation", means: "comparing all your medicine lists to make sure they match and nothing is missing or doubled" },
  { term: "Discrepancy", means: "a place where two of your records disagree, such as different doses for the same medicine" },
  { term: "Formulary", means: "the list of medicines a health plan or facility will cover" },
  { term: "Prior authorization", means: "approval your insurance must give before it will pay for some medicines or services" },
];

function normalize(text: string) {
  return text.toLowerCase().replace(/[“”"'‘’`]/g, "").replace(/[?!.,;:]+$/g, "").replace(/\s+/g, " ").trim();
}

export type TermMatch = { entry: MedicalTerm; viaAbbreviation?: string; viaAlias?: string; viaBrand?: string };

const index = new Map<string, TermMatch>();
for (const entry of medicalTerms) {
  index.set(normalize(entry.term), { entry });
  for (const brand of entry.brands ?? []) {
    const key = normalize(brand);
    if (!index.has(key)) index.set(key, { entry, viaBrand: brand });
  }
  for (const alias of entry.aliases ?? []) {
    const key = normalize(alias);
    if (!index.has(key)) index.set(key, { entry, viaAlias: alias });
  }
  for (const abbreviation of entry.abbreviations ?? []) {
    const key = normalize(abbreviation);
    if (!index.has(key)) index.set(key, { entry, viaAbbreviation: abbreviation });
  }
}

/** Finds a dictionary entry for a term or abbreviation, ignoring case, quotes, and a trailing plural "s". */
export function lookupMedicalTerm(text: string): TermMatch | undefined {
  const key = normalize(text).replace(/^(?:an?|the)\s+/, "");
  if (!key) return undefined;
  return index.get(key) ?? (key.endsWith("s") ? index.get(key.slice(0, -1)) : undefined);
}

const definitionPatterns = [
  /^what\s+(?:does|do)\s+(.+?)\s+(?:mean|stand for)\b/,
  /^what\s+is\s+(?:the\s+)?meaning\s+of\s+(.+)$/,
  /^(?:what(?:\s+is|\s+are|'s|s)|whats)\s+(.+)$/,
  /^(?:define|definition of|meaning of|explain|what about)\s+(.+)$/,
  /^(.+?)\s+(?:means?|meaning|stands for)\s*\??$/,
];

/**
 * Reads a "what does X mean?" or "what is X?" question and returns the dictionary entry for X.
 * A bare term ("HTN?") also counts. Returns undefined when X is not in the dictionary, so questions
 * like "What is my lisinopril dose?" fall through to the record answers.
 */
function termQuestionCandidates(question: string) {
  const text = normalize(question.replace(/[“”"'‘’`]/g, ""))
    .replace(/\s+(?:in|on)\s+my\s+(?:records?|chart|paperwork|papers|documents?)$/, "")
    .replace(/\s+in\s+(?:plain|simple)\s+(?:english|words|language)$/, "")
    .replace(/\s+mean$/, " mean");
  return { text, candidates: definitionPatterns.map((pattern) => text.match(pattern)?.[1]).filter((match): match is string => Boolean(match)) };
}

/** Word endings that build many medical words, for terms that are not in the dictionary. */
const wordEndings: readonly { ending: string; means: string; examples: string }[] = [
  { ending: "ectomy", means: "surgery to remove something", examples: "an appendectomy removes the appendix" },
  { ending: "otomy", means: "surgery that makes a cut into something", examples: "a tracheotomy is a cut into the windpipe" },
  { ending: "ostomy", means: "surgery that makes an opening to the outside of the body", examples: "an ileostomy makes an opening for the small intestine" },
  { ending: "oscopy", means: "looking inside the body with a thin camera", examples: "a colonoscopy looks inside the colon" },
  { ending: "plasty", means: "surgery to repair or reshape something", examples: "an angioplasty opens a blood vessel" },
  { ending: "itis", means: "inflammation (swelling, redness, or irritation)", examples: "arthritis is inflammation of the joints" },
  { ending: "algia", means: "pain", examples: "neuralgia is nerve pain" },
  { ending: "emia", means: "a condition of the blood", examples: "anemia means too few red blood cells" },
  { ending: "megaly", means: "enlargement", examples: "cardiomegaly is an enlarged heart" },
];

/** For a term not in the dictionary, explains the word ending, such as "-ectomy means surgery to remove something". */
export function explainWordEnding(question: string) {
  const { candidates } = termQuestionCandidates(question);
  const word = candidates[0]?.replace(/^(?:an?|the)\s+/, "");
  if (!word || /\s/.test(word)) return undefined;
  const match = wordEndings.find(({ ending }) => word.endsWith(ending) && word.length > ending.length + 2);
  if (!match) return undefined;
  return [
    `"${word.charAt(0).toUpperCase() + word.slice(1)}" is not in RENEW's medical dictionary yet, but words ending in "-${match.ending}" mean ${match.means}. For example, ${match.examples}.`,
    "Ask your care team or pharmacist exactly what this one means.",
  ];
}

/** True for "What does X mean?"-style questions, whether or not X is in the dictionary. */
export function isDefinitionQuestion(question: string) {
  const { text } = termQuestionCandidates(question);
  return /^what\s+(?:does|do)\s+.+\s+(?:mean|stand for)\b|^(?:define|definition of|meaning of)\s|\s(?:means?|stands for)$/.test(text);
}

export function findTermQuestion(question: string): TermMatch | undefined {
  const { text, candidates } = termQuestionCandidates(question);
  for (const candidate of [...candidates, text]) {
    const found = lookupMedicalTerm(candidate);
    if (found) return found;
  }
  return undefined;
}

/**
 * "Hypertension means high blood pressure." For an abbreviation, "HTN is short for hypertension." comes first;
 * for another name, "Suboxone is another name for buprenorphine-naloxone." Things (medicines, tests) read "X is a …".
 */
export function explainMedicalTerm({ entry, viaAbbreviation, viaAlias, viaBrand }: TermMatch) {
  const lines: string[] = [];
  if (viaAbbreviation && entry.plain) {
    lines.push(`"${viaAbbreviation}" means ${lowerFirst(entry.term)}.`);
  } else {
    if (viaAbbreviation) lines.push(`"${viaAbbreviation}" is short for ${lowerFirst(entry.term)}.`);
    if (viaBrand) lines.push(`"${viaBrand}" is a brand name for ${entry.article ? `${entry.article} ` : ""}${lowerFirst(entry.term)}.`);
    if (viaAlias) lines.push(`"${capitalize(viaAlias)}" is another name for ${entry.article ? `${entry.article} ` : ""}${lowerFirst(entry.term)}.`);
    const subject = entry.article ? capitalize(`${entry.article} ${lowerFirst(entry.term)}`) : entry.term;
    const verb = entry.plural ? "are" : entry.article || /^(?:a|an|the)\s/.test(entry.means) ? "is" : "means";
    lines.push(`${subject} ${verb} ${entry.means}.`);
  }
  if (entry.more) lines.push(entry.more);
  return lines;
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Lowercases the first letter, but keeps names that start with an acronym or a capitalized word in a name ("Hepatitis C"). */
function lowerFirst(term: string) {
  return /^(?:[A-Z]{2,}|Pap\b|Hepatitis|Human)/.test(term) ? term : term.charAt(0).toLowerCase() + term.slice(1);
}

/** Every way the term can be written, for finding it in the patient's records. */
export function medicalTermForms(entry: MedicalTerm) {
  return [entry.term, ...(entry.aliases ?? []), ...(entry.brands ?? []), ...(entry.abbreviations ?? [])];
}
