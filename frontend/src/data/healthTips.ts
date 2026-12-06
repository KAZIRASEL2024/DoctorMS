export interface HealthTip {
  slug: string;
  title: string;
  shortDescription: string;
  date: string;
  image: string;
  author: {
    name: string;
    qualifications: string;
    role: string;
    specialty: string;
    doctorId?: string;
  };
  content: {
    overview: string;
    keySymptoms: string[];
    preventiveHabits: string[];
    whenToSeeSpecialist: string[];
    clinicalTakeaway: string;
  };
  relatedTips: string[];
}

export const healthTips: HealthTip[] = [
  {
    slug: "heart-health-essentials",
    title: "Heart Health Essentials: What Every Adult Should Know About Cardiovascular Wellness",
    shortDescription: "Understanding your cardiovascular risk factors and the daily habits that protect your heart for decades.",
    date: "28 NOVEMBER 2026",
    image: "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80",
    author: {
      name: "Dr. Imran Karim",
      qualifications: "MBBS, MD (Cardiology), FACC (USA)",
      role: "Senior Consultant — Cardiology",
      specialty: "Cardiology",
    },
    content: {
      overview: "Cardiovascular disease remains the leading cause of mortality worldwide, yet up to 80% of premature heart attacks and strokes are preventable through lifestyle modification and early risk factor management. At Mir Health, our Cardiology department sees thousands of patients annually, and the pattern is clear: those who adopt heart-healthy habits in their 30s and 40s dramatically reduce their lifetime risk. This article distills the most evidence-based, practical guidance for protecting your heart at every age.",
      keySymptoms: [
        "Chest discomfort or pressure, especially with exertion",
        "Unexplained shortness of breath during routine activities",
        "Palpitations or irregular heartbeat episodes",
        "Unexplained fatigue, dizziness, or cold sweats",
        "Swelling in ankles, feet, or legs",
      ],
      preventiveHabits: [
        "Walk briskly 30 minutes daily, 5 days a week — even 10-minute bouts count",
        "Adopt a Mediterranean-style diet: vegetables, fruits, whole grains, fish, olive oil, nuts",
        "Keep blood pressure below 130/80 mmHg through diet, exercise, and medication if needed",
        "Maintain LDL cholesterol under 100 mg/dL (under 70 mg/dL if high risk)",
        "Quit tobacco completely — risk drops 50% within one year of cessation",
        "Limit alcohol to ≤1 drink daily (women) or ≤2 (men)",
        "Prioritize 7–8 hours of quality sleep; treat sleep apnea if present",
        "Manage stress through mindfulness, hobbies, or professional support",
      ],
      whenToSeeSpecialist: [
        "Family history of premature heart disease (father/brother <55, mother/sister <65)",
        "Personal history of hypertension, diabetes, or high cholesterol",
        "Post-menopausal women with new cardiac symptoms",
        "Anyone planning vigorous exercise after age 40 with cardiac risk factors",
        "Post-COVID-19 patients with persistent chest symptoms or reduced exercise tolerance",
      ],
      clinicalTakeaway: "Your heart doesn't send warning emails — it sends symptoms. The most powerful prescription I write isn't a medication; it's a daily 30-minute walk and a plate half-filled with vegetables. Come see us for a baseline cardiac risk assessment if you're over 40 or have any risk factor above. Early intervention adds decades to healthy life.",
    },
    relatedTips: ["managing-hypertension-naturally", "diabetes-heart-connection", "post-covid-cardiac-care"],
  },
  {
    slug: "breathing-better-lung-health",
    title: "Breathing Better: A Pulmonologist's Guide to Lifelong Lung Health",
    shortDescription: "From air quality to exercise, practical strategies to protect your respiratory system in a changing environment.",
    date: "15 NOVEMBER 2026",
    image: "https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=600&q=80",
    author: {
      name: "Dr. Rehana Sheikh",
      qualifications: "MBBS, MD (Pulmonary Medicine), FCCP (USA)",
      role: "Senior Consultant — Pulmonology",
      specialty: "Pulmonology",
      doctorId: "926d8ef1-e762-4625-b1c2-ecdbdc3aaefb",
    },
    content: {
      overview: "Our lungs process over 10,000 liters of air daily, yet we rarely think about them until breathing becomes difficult. In Bangladesh, where urban air quality frequently exceeds WHO safe limits and seasonal allergens peak during harvest, respiratory health deserves daily attention. Chronic respiratory diseases — asthma, COPD, interstitial lung disease — affect millions, but early intervention and environmental control can preserve lung function for decades. As a pulmonologist, I see the difference between patients who act early and those who wait.",
      keySymptoms: [
        "Persistent cough lasting more than 3 weeks",
        "Wheezing or whistling sound when breathing",
        "Shortness of breath disproportionate to activity level",
        "Frequent respiratory infections or prolonged recovery",
        "Chest tightness, especially at night or early morning",
      ],
      preventiveHabits: [
        "Monitor daily AQI (Air Quality Index); limit outdoor exertion when AQI > 100",
        "Use N95 masks during high pollution days, construction work, or dust exposure",
        "Keep indoor air clean: HEPA air purifiers, avoid indoor smoking, ventilate while cooking",
        "Practice diaphragmatic breathing exercises 5 minutes daily to strengthen respiratory muscles",
        "Stay up to date with vaccinations: annual flu, pneumococcal (PPSV23/PCV13), COVID-19 boosters",
        "If you smoke, quit today — lung function decline slows immediately after cessation",
        "Maintain healthy weight; obesity restricts diaphragmatic movement and worsens asthma",
        "Exercise regularly — aerobic activity improves ventilation-perfusion matching and lung capacity",
      ],
      whenToSeeSpecialist: [
        "Asthma symptoms requiring rescue inhaler >2 times/week or nighttime awakenings >2 times/month",
        "COPD exacerbations requiring antibiotics or steroids more than twice yearly",
        "Unexplained chronic cough despite treatment for reflux, allergies, and post-nasal drip",
        "Abnormal chest X-ray or CT findings requiring specialist interpretation",
        "Occupational exposure to silica, asbestos, chemicals, or organic dusts",
      ],
      clinicalTakeaway: "Lungs are forgiving but not infinite. Every cigarette, every day of high pollution exposure, every untreated infection chips away at your respiratory reserve. The patients who breathe freely at 80 are the ones who protected their lungs at 40. Schedule a baseline spirometry if you have any risk factor — it's a 15-minute test that can change your trajectory.",
    },
    relatedTips: ["asthma-control-action-plan", "post-covid-lung-recovery", "air-quality-and-children"],
  },
  {
    slug: "cancer-prevention-early-detection",
    title: "Cancer Prevention & Early Detection: An Oncologist's Evidence-Based Roadmap",
    shortDescription: "Screening guidelines, lifestyle modifications, and warning signs that could save your life through early intervention.",
    date: "03 NOVEMBER 2026",
    image: "https://images.unsplash.com/photo-1594824449179-0d4b5c444155?auto=format&fit=crop&w=600&q=80",
    author: {
      name: "Dr. Farzana Haque",
      qualifications: "MBBS, MD (Oncology), MRCP (UK), ECMO Certified",
      role: "Senior Consultant — Medical Oncology",
      specialty: "Oncology",
    },
    content: {
      overview: "Cancer is not a single disease but a collection of over 200 distinct conditions, each with its own risk factors, screening protocols, and treatment pathways. The encouraging reality: 30–50% of cancers are preventable through lifestyle choices, and early detection dramatically improves survival — stage I breast cancer has a 99% 5-year survival rate versus 28% for stage IV. At Mir Health's Oncology Center, we emphasize that screening is not about finding cancer; it's about finding peace of mind, or catching it when it's most curable.",
      keySymptoms: [
        "Unexplained weight loss >5 kg over 6 months without dieting",
        "Persistent fatigue unrelieved by rest",
        "New lumps, thickening, or skin changes anywhere on the body",
        "Changes in bowel or bladder habits lasting >2 weeks",
        "Persistent cough, hoarseness, or difficulty swallowing",
        "Unexplained bleeding or bruising",
        "Persistent indigestion or discomfort after eating",
      ],
      preventiveHabits: [
        "Maintain BMI 18.5–24.9; obesity links to 13 cancer types including breast, colorectal, endometrial",
        "150 minutes moderate or 75 minutes vigorous exercise weekly — reduces colon, breast, endometrial cancer risk",
        "Plant-forward diet: 5+ servings vegetables/fruits daily, whole grains, limit red meat to <350g/week, avoid processed meats",
        "Alcohol: zero is best for cancer prevention; if consumed, ≤1 drink daily (women), ≤2 (men)",
        "Sun protection: broad-spectrum SPF 30+, protective clothing, avoid 10 AM–4 PM peak UV",
        "Tobacco: complete avoidance — causes 22% of all cancer deaths globally",
        "Vaccinations: HPV vaccine (ages 9–26, up to 45) prevents cervical, oropharyngeal, anal cancers; Hepatitis B vaccine prevents liver cancer",
        "Regular screening per guidelines below — this is your most powerful tool",
      ],
      whenToSeeSpecialist: [
        "Breast: Women 40–44 optional annual mammogram; 45–54 annual; 55+ biennial (or continue annual). Clinical breast exam annually.",
        "Cervical: Women 21–29 Pap every 3 years; 30–65 Pap + HPV co-testing every 5 years or Pap alone every 3 years.",
        "Colorectal: Average risk adults 45–75: colonoscopy every 10 years, FIT annually, or CT colonography every 5 years.",
        "Lung: Adults 50–80 with 20 pack-year history, current or quit <15 years: annual low-dose CT.",
        "Prostate: Men 50+ (45 if high risk): shared decision-making with PSA testing.",
        "Any symptom above persisting >2 weeks warrants prompt evaluation.",
      ],
      clinicalTakeaway: "Cancer doesn't announce itself with fanfare — it whispers. The patients who walk out of my clinic cured are the ones who listened to those whispers through screening. Don't wait for symptoms. Schedule your age-appropriate screenings this month. The 30 minutes you spend on a mammogram or colonoscopy could give you 30 more years with your grandchildren.",
    },
    relatedTips: ["breast-cancer-self-exam-guide", "colorectal-screening-options", "hpv-vaccine-facts"],
  },
  {
    slug: "joint-health-mobility-life",
    title: "Joint Health for Life: An Orthopaedic Surgeon's Guide to Staying Active and Pain-Free",
    shortDescription: "Preventing osteoarthritis, managing joint pain, and knowing when surgery becomes the right choice.",
    date: "22 OCTOBER 2026",
    image: "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=600&q=80",
    author: {
      name: "Dr. Tanvir Hoque",
      qualifications: "MBBS, MS (Orthopaedics), FRCS (Edin), Arthroscopy Fellowship (Germany)",
      role: "Senior Consultant — Orthopaedics",
      specialty: "Orthopaedics",
    },
    content: {
      overview: "Your joints are engineering marvels — self-lubricating, load-bearing surfaces designed to last a lifetime. Yet osteoarthritis affects over 300 million people globally, and joint replacement surgeries are among the most common procedures worldwide. The good news: joint degeneration is not inevitable. As an orthopaedic surgeon who performs hundreds of joint replacements annually, I can tell you that the patients who avoid my operating room the longest are those who invested in their joints decades earlier. This guide covers prevention, conservative management, and the decision-making process for surgery.",
      keySymptoms: [
        "Joint stiffness lasting >30 minutes after waking or inactivity",
        "Pain that worsens with activity and improves with rest",
        "Grinding, clicking, or catching sensation in the joint",
        "Visible swelling or deformity around a joint",
        "Progressive limitation in range of motion affecting daily tasks",
      ],
      preventiveHabits: [
        "Maintain healthy weight — every 1 kg excess weight adds 4 kg load on knee joints during walking",
        "Low-impact aerobic exercise: swimming, cycling, elliptical — 150 minutes weekly protects cartilage",
        "Strength training 2–3 times weekly: strong quadriceps reduce knee osteoarthritis risk by 30–50%",
        "Proper footwear: supportive shoes with cushioned soles; replace running shoes every 600–800 km",
        "Workplace ergonomics: anti-fatigue mats for standing jobs, proper lifting technique (bend knees, not back)",
        "Treat injuries promptly: ACL tears, meniscus injuries left untreated accelerate osteoarthritis by 10–15 years",
        "Vitamin D and calcium adequacy: 1000–1200 mg calcium, 800–1000 IU vitamin D daily for bone health",
        "Avoid repetitive high-impact loading on hard surfaces (concrete running, excessive stair climbing)",
      ],
      whenToSeeSpecialist: [
        "Joint pain persisting >6 weeks despite rest, NSAIDs, and activity modification",
        "Mechanical symptoms: locking, giving way, inability to fully straighten or bend joint",
        "Pain severe enough to disrupt sleep or prevent basic activities (walking, dressing, stairs)",
        "Radiographic evidence of moderate-to-severe joint space narrowing with correlating symptoms",
        "Failed conservative management: physical therapy, bracing, injections no longer provide meaningful relief",
      ],
      clinicalTakeaway: "Joint replacement is a remarkable operation — 95% of patients report significant pain relief and functional improvement. But it's a once-per-lifetime procedure per joint with a 15–20 year lifespan. My goal as your surgeon is to delay that conversation as long as possible through prevention, then time the surgery perfectly when it arrives. Don't let joint pain steal your mobility — early intervention keeps you moving, and movement is medicine for your joints.",
    },
    relatedTips: ["knee-pain-exercise-guide", "shoulder-injury-prevention", "when-to-consider-joint-replacement"],
  },
  {
    slug: "diabetes-thyroid-metabolic-wellness",
    title: "Diabetes & Thyroid Mastery: An Endocrinologist's Blueprint for Metabolic Health",
    shortDescription: "Blood sugar control, thyroid balance, and the interconnected metabolic systems that power your daily life.",
    date: "08 OCTOBER 2026",
    image: "https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=600&q=80",
    author: {
      name: "Dr. Nadia Rahman",
      qualifications: "MBBS, MD (Endocrinology), FRACP (Aus), Diabetes Educator Certified",
      role: "Senior Consultant — Endocrinology & Diabetes",
      specialty: "Endocrinology",
    },
    content: {
      overview: "Your endocrine system is the body's master communication network — hormones coordinating metabolism, growth, reproduction, and stress response. In Bangladesh, diabetes affects 1 in 8 adults (over 13 million people), and thyroid disorders affect 1 in 10, yet both are vastly underdiagnosed. As an endocrinologist, I see the devastating complications of uncontrolled diabetes — blindness, kidney failure, amputations, heart attacks — that are almost entirely preventable with early detection and consistent management. Thyroid disorders, meanwhile, silently affect energy, weight, mood, and fertility. This article provides the roadmap I give every new patient.",
      keySymptoms: [
        "Diabetes: excessive thirst, frequent urination, unexplained weight loss, blurred vision, slow-healing wounds",
        "Hypothyroidism: fatigue, weight gain, cold intolerance, dry skin, hair loss, constipation, depression",
        "Hyperthyroidism: weight loss despite increased appetite, heat intolerance, palpitations, anxiety, tremor",
        "Both: menstrual irregularities, infertility, high cholesterol unresponsive to diet",
      ],
      preventiveHabits: [
        "Diabetes screening: All adults 35+ (or 25+ if South Asian) every 3 years; annually if prediabetes (HbA1c 5.7–6.4%)",
        "Thyroid screening: TSH at age 35, then every 5 years; earlier if family history, autoimmune disease, or pregnancy planning",
        "Nutrition: consistent carbohydrate distribution, 25–30g fiber daily, limit refined carbs and sugary beverages",
        "Exercise: 150 minutes moderate aerobic + 2–3 resistance sessions weekly — improves insulin sensitivity for 24–48 hours post-exercise",
        "Weight management: 5–7% weight loss reduces diabetes risk by 58% in prediabetes (Diabetes Prevention Program data)",
        "Sleep: 7–8 hours nightly; sleep deprivation increases insulin resistance and cortisol",
        "Stress management: chronic stress elevates cortisol → increased blood glucose and thyroid dysfunction",
        "Medication adherence: if prescribed, take consistently; metformin, GLP-1 agonists, SGLT2 inhibitors, levothyroxine require daily reliability",
      ],
      whenToSeeSpecialist: [
        "Newly diagnosed diabetes or HbA1c >7.5% despite current treatment",
        "Thyroid nodules >1 cm on ultrasound or any nodule with suspicious features",
        "Pregnancy planning with diabetes or thyroid disease — requires preconception optimization",
        "Recurrent hypoglycemia, diabetic ketoacidosis, or thyroid storm episodes",
        "Diabetes complications: retinopathy, nephropathy, neuropathy, or cardiovascular disease",
        "Thyroid dysfunction during pregnancy or postpartum (affects 5–10% of women)",
      ],
      clinicalTakeaway: "Diabetes and thyroid disorders are not life sentences — they are manageable conditions that require partnership between you and your care team. The patients who thrive are those who understand their numbers (HbA1c, TSH, lipid panel), move daily, eat mindfully, and show up for their appointments. Your metabolic health determines your energy, your longevity, and your quality of life. Invest in it with the same discipline you'd apply to your career or your children's education.",
    },
    relatedTips: ["gestational-diabetes-guide", "thyroid-nodule-evaluation", "continuous-glucose-monitoring"],
  },
  {
    slug: "brain-health-stroke-prevention",
    title: "Protecting Your Brain: A Neurologist's Strategy for Stroke Prevention and Cognitive Vitality",
    shortDescription: "Stroke risk reduction, early warning signs, and lifestyle pillars for lifelong brain health.",
    date: "25 SEPTEMBER 2026",
    image: "https://images.unsplash.com/photo-1568605114967-8130f3a36994?auto=format&fit=crop&w=600&q=80",
    author: {
      name: "Dr. Kamal Mahmud",
      qualifications: "MBBS, MD (Neurology), DM (Neurology), FAAN (USA)",
      role: "Senior Consultant — Neurology",
      specialty: "Neurology",
    },
    content: {
      overview: "The brain is your most precious organ — the repository of your memories, personality, and every capacity that makes you human. Yet stroke is the second leading cause of death globally and a leading cause of disability. In Bangladesh, stroke incidence is rising due to increasing hypertension, diabetes, and aging population. As a neurologist who runs our Acute Stroke Unit, I've seen the difference between patients who arrive within the 'golden hour' and those who don't. Time is brain: 1.9 million neurons die every minute during a stroke. But the most powerful stroke treatment isn't tPA or thrombectomy — it's prevention. This guide covers the modifiable risk factors that account for 90% of stroke burden.",
      keySymptoms: [
        "FAST: Face drooping, Arm weakness, Speech difficulty — Time to call emergency (999/102)",
        "Sudden severe headache ('worst headache of life') — possible subarachnoid hemorrhage",
        "Sudden vision loss in one or both eyes, or double vision",
        "Sudden dizziness, loss of balance, or coordination",
        "Sudden confusion, memory loss, or difficulty understanding speech",
        "Transient ischemic attack (TIA) — stroke symptoms resolving within 24 hours; WARNING SIGN requiring urgent evaluation",
      ],
      preventiveHabits: [
        "Blood pressure control: target <130/80 — single most impactful stroke prevention measure (reduces risk 40–50%)",
        "Atrial fibrillation detection and anticoagulation: AFib increases stroke risk 5-fold; CHA₂DS₂-VASc score guides treatment",
        "Diabetes management: HbA1c <7% reduces microvascular and macrovascular complications",
        "Cholesterol management: high-intensity statin for secondary prevention; LDL <70 mg/dL for high risk",
        "Mediterranean or MIND diet: leafy greens, berries, nuts, olive oil, fish — associated with slower cognitive decline",
        "Physical activity: 150 minutes moderate aerobic weekly — improves cerebral blood flow and neuroplasticity",
        "Cognitive engagement: learn new skills, languages, instruments — builds cognitive reserve",
        "Sleep: 7–8 hours; treat sleep apnea (independently increases stroke risk 2–4x)",
        "Alcohol: ≤1 drink daily; heavy drinking increases hemorrhagic stroke risk",
        "Smoking cessation: risk drops to never-smoker level within 5 years of quitting",
      ],
      whenToSeeSpecialist: [
        "Any TIA or stroke symptoms — go to emergency department IMMEDIATELY, not a clinic",
        "Uncontrolled hypertension despite 2–3 medications",
        "New-onset atrial fibrillation or palpitations with irregular pulse",
        "Memory concerns affecting daily function — formal cognitive assessment warranted",
        "Family history of early stroke (<60) or cerebral aneurysm — consider screening MRA",
        "Migraine with aura, especially in women on oral contraceptives or smokers — stroke risk elevated",
      ],
      clinicalTakeaway: "Stroke doesn't discriminate by age, gender, or status — but it heavily discriminates by preparation. The patients who walk out of our stroke unit are the ones who controlled their blood pressure, took their anticoagulation, and recognized FAST symptoms. The ones who don't make it often ignored the warning signs or skipped their medications. Your brain has no backup. Protect it like your life depends on it — because it does.",
    },
    relatedTips: ["tia-warning-signs-action", "blood-pressure-home-monitoring", "cognitive-reserve-building"],
  },
];

export function getHealthTipBySlug(slug: string): HealthTip | undefined {
  return healthTips.find((tip) => tip.slug === slug);
}

export function getRelatedHealthTips(slug: string): HealthTip[] {
  const tip = getHealthTipBySlug(slug);
  if (!tip) return [];
  return healthTips.filter((t) => tip.relatedTips.includes(t.slug));
}