// Pages that use the redesigned article template (src/layouts/ArticleLayout.astro).
// This list is the ONLY opt-in: a page listed here is rendered by
// src/pages/[...article].astro; every other page keeps ContentLayout through
// src/pages/[...slug].astro, unchanged. To add a page, add one entry.
//
// Rollout (October 2026): the five pilot page types, then the health family.
// Add other families only after Randy approves each batch.
//
// Per page (src/lib/article/config.ts has the types and defaults):
//   family       'health' or 'review': sets the breadcrumb section
//   section      breadcrumb parent (SECTIONS), or 'none' for a top-level page
//                (Home › page); required when no `family` gives it
//   crumb        the page's own breadcrumb label; defaults to its H1 when that
//                is short, otherwise required (the build says so)
//   variant      'hub' for link-collection pages (default: 'article')
//   quickAnswer  Randy's wording, or a summary of the article's own text that
//                Randy approved; never outside facts
//   related      optional; existing pages only (checked at build); `title`
//                defaults to the target page's H1. No links = no section.
//   relatedHub   optional "see all" link under Related Topics
import type { ArticlePageConfig } from '@/lib/article/config';

export const ARTICLE_PAGES: Record<string, ArticlePageConfig> = {
  // A. Health condition (the approved prototype).
  '/burial-insurance/copd/': {
    section: 'healthConditions',
    crumb: 'COPD',
    // Wording supplied by Randy (October 2026).
    quickAnswer:
      'People with COPD can still get burial insurance, and many qualify for first-day coverage. Your options depend on how severe your COPD is, which medications you take, whether you use oxygen and any recent hospitalizations. More severe COPD can limit your options and may require a plan with a two-year waiting period.',
    related: [
      { title: 'Emphysema Burial Insurance', href: '/burial-insurance/emphysema/' },
      { title: 'Chronic Bronchitis Burial Insurance', href: '/burial-insurance/chronic-bronchitis/' },
      { title: 'Oxygen Use Burial Insurance', href: '/burial-insurance/oxygen-use/' },
      { title: 'Asthma Burial Insurance', href: '/burial-insurance/asthma/' },
      { title: 'Burial Insurance for Smokers', href: '/burial-insurance/for-smokers/' },
      { title: 'Sleep Apnea Burial Insurance', href: '/burial-insurance/sleep-apnea/' },
    ],
    relatedHub: {
      title: 'All respiratory & lung conditions',
      href: '/burial-insurance/respiratory-lung-conditions/',
    },
  },

  // B. Company review.
  '/aetna-burial-insurance-review/': {
    section: 'companyReviews',
    crumb: 'Aetna',
    related: [
      { href: '/burial-insurance/top-10-final-expense-life-insurance-companies/' },
      { href: '/burial-insurance/american-amicable-life-insurance-review/' },
      { href: '/foresters-burial-insurance-review/' },
      { href: '/family-benefit-life-burial-insurance-review/' },
      // The review names Aetna "the #1 choice for COPD or very overweight".
      { href: '/burial-insurance/copd/' },
      { href: '/burial-insurance/overweight-obese/' },
    ],
    relatedHub: { title: 'All company reviews', href: '/a-z-companies/' },
    quickAnswer:
      'Aetna offers first-day coverage through its Level Benefit Plan, and many applicants who pass its health questions can get immediate coverage at competitive prices. Applicants with certain health issues may be offered the Aetna modified plan instead, which has a 2-year waiting period for a natural death: during that time it returns the premiums paid plus 10%, and the full benefit applies from the third policy year.',
  },

  // C. Primary pillar.
  '/burial-insurance/': {
    section: 'none',
    crumb: 'Burial Insurance',
    quickAnswer:
      'Burial insurance is permanent whole life insurance that pays your chosen beneficiary when you die, covering funeral costs, medical bills and other final expenses. Your premium stays the same for life, and coverage typically ranges from $5,000 to $25,000. You qualify by answering health questions instead of taking a medical exam. The most valuable policies give first-day coverage, while guaranteed acceptance plans with no health questions include a two-year waiting period for natural death.',
    related: [
      { href: '/how-much-does-final-expense-insurance-cost/' },
      { href: '/burial-insurance/for-seniors/' },
      { href: '/burial-insurance/life-insurance-with-no-waiting-period/' },
      { href: '/burial-insurance/guaranteed-issue-life-insurance-for-seniors/' },
      { href: '/burial-insurance/how-to-apply-for-burial-insurance/' },
      { href: '/burial-insurance/top-10-final-expense-life-insurance-companies/' },
    ],
    relatedHub: { title: 'All health conditions A to Z', href: '/a-z-health/' },
  },

  // D. General article.
  '/how-much-does-final-expense-insurance-cost/': {
    section: 'burialInsurance',
    crumb: 'Final Expense Insurance Cost',
    related: [
      { href: '/finding-affordable-burial-insurance/' },
      { href: '/burial-insurance/cheap/' },
      { href: '/how-much-does-a-funeral-cost/' },
      { href: '/burial-insurance/for-smokers/' },
      { href: '/burial-insurance/life-insurance-with-no-waiting-period/' },
      { href: '/final-expense-life-insurance-complete-guide/' },
    ],
    quickAnswer:
      'Final expense insurance cost depends mainly on your age, sex, health, tobacco use, state, the plan you qualify for and your coverage amount. In the sample rates published on our company reviews, $10,000 of coverage with Family Benefit Life or Aetna costs about $22 to $146 a month, from a 50-year-old woman to an 80-year-old man. Graded plans for people with health issues cost more, and guaranteed issue plans cost more and make you wait two years for the full natural-death benefit. Comparing companies is the only way to know your actual price.',
  },

  // Health pilot (10 pages, October 2026): representative health-condition
  // structures before the wider health rollout. Breadcrumb: Home › Health
  // Conditions › H1 (explicit `crumb` only where the H1 is too long).
  '/burial-insurance-substance-abuse-drug-abuse/': {
    crumb: 'Substance Abuse',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with a substance abuse history, but your options depend mostly on how long you’ve been sober and what each insurance company’s application asks. If you’re currently using, first-day coverage depends on whether you can truthfully answer that company’s health questions; if you can’t, guaranteed acceptance burial insurance, which asks no health questions and has a 2-year waiting period, is your option. Recent treatment or hospitalization limits your choices. Most companies look for about two years (24 months) of sobriety before offering first-day coverage, although exact lookback requirements vary by company.',
  },
  '/burial-insurance/transferring-activities-of-daily-living-adl/': {
    family: 'health',
    crumb: 'Help with Transferring',
    quickAnswer:
      'If you currently need another person’s help transferring between your bed, a chair, the toilet, or a wheelchair, you won’t qualify for first-day coverage, but you can still buy burial insurance. Guaranteed acceptance burial insurance asks no health questions and is the option for anyone who needs help with an activity of daily living. It carries a two-year waiting period: a covered accidental death can pay the full benefit right away, while a natural death in the first two years refunds your premiums plus a contract-specified amount, typically 7% to 10%.',
  },
  '/burial-insurance/need-help-with-dressing-activities-of-daily-living-adl/': {
    family: 'health',
    crumb: 'Help with Dressing',
    quickAnswer:
      'If another person currently helps you get dressed, guaranteed acceptance burial insurance is the option we recommend, because plans that ask health questions will decline you while you need this help. Guaranteed acceptance asks no health questions, but it costs more and has a two-year waiting period for natural death. If you die of natural causes during those two years, your beneficiaries get your premiums back plus an additional amount set by the policy, typically 7% to 10%, while a covered accidental death can pay the full benefit from day one.',
  },
  '/burial-insurance/stent/': {
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance after a heart stent, but timing and recovery matter more than anything. Reaching 2 years after your stent is generally when you get the lowest rates and first-day coverage with most top carriers. Within those 2 years, you may get a level or graded plan, and one insurance company may offer first-day coverage, depending on your eligibility. Finish any pending heart tests or cardiology consultations before you apply.',
  },
  '/burial-insurance/oxygen-use/': {
    family: 'health',
    quickAnswer:
      'Continuous (24/7) oxygen use is generally a serious underwriting issue and commonly leads to a guaranteed issue plan with a 2-year waiting period. Oxygen used with CPAP for sleep apnea, only after exercise or seasonally may be treated differently. Some oxygen users qualify for graded coverage, or even first-day coverage with the right carrier, so the right plan depends on matching your exact circumstances to each insurance company’s underwriting rules.',
  },
  '/burial-insurance/hospitalized/': {
    family: 'health',
    quickAnswer:
      'Burial insurance after a hospital stay depends on how recent the stay was and what caused it. No insurance company offers first-day coverage to people who are currently hospitalized, so guaranteed acceptance burial insurance with no health questions is your only option, with a two-year waiting period for natural death. If you die of natural causes during those two years, your beneficiary receives the premiums paid plus an additional amount set by the policy, typically 7% to 10%. If your condition improves and enough time passes, better options can open up.',
  },
  '/burial-insurance/blood-thinner/': {
    family: 'health',
    quickAnswer:
      'Taking a blood thinner doesn’t automatically disqualify you from burial insurance, and coverage is often available on warfarin or other anticoagulants. What matters is why you take it: insurance companies weigh your underlying condition, its stability and your history, not just the drug itself. If your condition is well controlled, you may still qualify for coverage with no waiting period; if it isn’t, you’ll likely be pushed into higher-priced plans with delays.',
  },
  '/burial-insurance/sarcoidosis/': {
    family: 'health',
    quickAnswer:
      'Burial insurance with sarcoidosis depends on how serious and stable the condition is. Mild sarcoidosis qualifies you for first-day coverage with most life insurance companies, and moderate sarcoidosis needing minimal treatment may qualify with some companies. If you need supplemental oxygen, qualifying for first-day coverage will be challenging, but you will be eligible for guaranteed acceptance. Needing another person’s help with bathing, dressing, eating, toileting or transferring means guaranteed acceptance, which has a two-year waiting period for natural causes of death.',
  },
  '/final-expense-life-insurance-diabetics/': {
    crumb: 'Diabetic Final Expense',
    family: 'health',
    quickAnswer:
      'Most people with Type 1 or Type 2 diabetes still qualify for final expense life insurance, and many companies will approve you even if you use insulin. Insurers judge how stable your diabetes is: your A1C level, your medications and any recent dosage changes, complications like neuropathy or kidney disease, and diabetes-related hospital stays in the last year. Controlled diabetes can qualify for first-day coverage with no medical exam. Unstable cases often get pushed into higher-cost plans with a two-year waiting period.',
  },

  // Health rollout (October 2026): every remaining health-condition and
  // health-category page. Same breadcrumb rule as the pilot.
  '/burial-insurance-breast-cancer/': {
    crumb: 'Breast Cancer',
    family: 'health',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'If you currently have breast cancer, are in remission, or are in treatment because the cancer is still present, traditional burial insurance isn’t available, and guaranteed acceptance coverage, with higher premiums and a two-year waiting period, is the option. Hormone therapy you continue after successful treatment does not by itself mean the cancer is active, and how it’s treated depends on the insurance company. If you’ve finished treatment, you’re cancer-free, and it’s been more than 24 months since your last treatment, you can honestly answer “no” to the breast cancer question. You’re then eligible for a level death benefit plan with first-day coverage from insurance companies with only a two-year look-back period on breast cancer.',
  },
  '/burial-insurance-defibrillator/': {
    family: 'health',
    quickAnswer:
      'Yes, you can still get burial insurance with a defibrillator, but insurance companies treat an implanted defibrillator (ICD) as a sign of serious cardiac risk, so your options depend on when it was implanted and how stable your heart condition is. With an implant in the last two years, many carriers will only offer guaranteed issue whole life insurance with a two-year waiting period. First-day coverage may still be available with the right company in some states if you otherwise qualify, and an ICD in place for over 24 months can qualify for first-day coverage with many companies.',
  },
  '/burial-insurance-diabetic-complications/': {
    family: 'health',
    crumb: 'Diabetic Complications',
    quickAnswer:
      'Yes, you can get burial insurance with diabetic complications such as amputation, diabetic coma, insulin shock, neuropathy, nephropathy or retinopathy. Your options depend on which complications you have, whether you handle your activities of daily living (ADLs) on your own, and your full health history. A diabetic amputation or a recent diabetic coma is a significant underwriting issue, and needing another person’s help with ADLs such as bathing, dressing, eating, toileting or transferring means a guaranteed acceptance plan with a 2-year wait. Depending on your complications, some companies can still offer first-day coverage.',
  },
  '/burial-insurance-kidney-failure/': {
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with kidney failure, but your options can be limited. On dialysis, most companies will only offer guaranteed issue policies with a 2-year waiting period. A narrow first-day exception may exist in certain states if you follow your doctor’s treatment plan, take your prescribed medication and otherwise meet the company’s underwriting requirements. With a less severe kidney condition, you may have better options.',
  },
  '/burial-insurance-with-lung-cancer/': {
    family: 'health',
    quickAnswer:
      'If you currently have lung cancer or are in remission, you need guaranteed acceptance whole life insurance, which has a two-year waiting period. If you die of lung cancer or another illness in those first two years, the policy refunds your premiums plus an additional amount set by the policy, typically 7% to 10%. If your doctor has declared you cancer-free but you were treated within the last 24 months, most companies will only offer a graded or guaranteed acceptance plan with a waiting period, but one insurance company may offer first-day coverage, depending on its eligibility rules and your state. Once you’ve finished treatment for over two years and are cancer-free, you’re eligible for first-day coverage with companies that only look back two years for lung cancer.',
  },
  '/burial-insurance/adl-activities-of-daily-living/': {
    family: 'health', crumb: 'Activities of Daily Living',
    quickAnswer:
      'If you need help with activities of daily living, such as eating, bathing, dressing or using the bathroom, you will not qualify for first-day coverage. The only plan you will qualify for is guaranteed issue burial insurance, which asks no health questions. It costs a bit more and limits the death benefit for natural causes during the first two years, then pays 100% for any cause of death.',
  },
  '/burial-insurance/afib/': {
    crumb: 'AFib Burial Insurance',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with AFib, and well-controlled, stable atrial fibrillation can qualify for first-day coverage with the right carrier. Insurers focus on medical control rather than how long you’ve had AFib, so your treatment and broader heart and health history matter. If your AFib is recent, uncontrolled or tied to other heart conditions, you’re more likely to be placed in a higher-cost policy with a waiting period.',
  },
  '/burial-insurance/aids-hiv/': {
    family: 'health',
    crumb: 'AIDS or HIV',
    quickAnswer:
      'Yes, you can get burial insurance with AIDS or HIV, but you will not qualify for a plan with first-day coverage. Your option is guaranteed issue whole life insurance, which has a mandatory two-year waiting period: if you die of natural causes during that time, the policy refunds the premiums paid plus interest instead of paying the full death benefit. A stable, undetectable viral load does not change the 2-year waiting period on burial insurance.',
  },
  '/burial-insurance/alcohol-or-drug-abuse/': {
    crumb: 'Alcohol or Drug Abuse',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with a history of alcohol or drug abuse, but timing and recovery matter. Recent or ongoing abuse will likely limit you to guaranteed issue burial insurance, with higher premiums and a waiting period. Most companies look for about 2 years (24 months) of sobriety before approving better policies, although exact lookback questions vary by company. With 1 to 2 years of sobriety, it depends on timing and the company: some offer graded coverage, while guaranteed issue may still be the realistic option.',
  },
  '/burial-insurance/aneurysm/': {
    crumb: 'Aneurysm Burial Insurance',
    family: 'health',
    quickAnswer:
      'You can often get burial insurance after an aneurysm, but no single cutoff applies. Carrier look-backs vary, commonly from 6 to 24 months after diagnosis, treatment or surgery. A repaired aneurysm, or a small, stable aneurysm your doctor is monitoring, may qualify for first-day coverage with certain companies in some states. A recent, growing or high-risk aneurysm, a pending repair or other health conditions can lead to a graded, modified or guaranteed issue plan with a waiting period.',
  },
  '/burial-insurance/angina/': {
    crumb: 'Angina Burial Insurance',
    family: 'health',
    quickAnswer:
      'You can often get burial insurance with angina, but timing and medications matter. Some carriers consider first-day coverage after more than a year without chest pain or certain medications, while others look back 24 months. Current use of a long-acting nitrate such as isosorbide can restrict your options, and an old nitroglycerin prescription you no longer use is viewed differently from recent use. Recent angina may lead to a graded, modified, or guaranteed issue plan, although a narrow first-day exception may exist in some states for otherwise qualifying applicants.',
  },
  '/burial-insurance/arrhythmia/': {
    crumb: 'Arrhythmia Burial Insurance',
    family: 'health',
    quickAnswer:
      'Yes, arrhythmia won’t automatically disqualify you from burial insurance. Carriers look at the type and severity of your irregular heartbeat and your overall heart health. If your arrhythmia is mild or well-managed, you may still get first-day coverage, and some companies don’t ask about it at all. If it’s severe or tied to other heart problems, you’ll likely face higher premiums or be pushed into guaranteed issue plans with waiting periods.',
  },
  '/burial-insurance/asthma/': {
    crumb: 'Asthma Burial Insurance',
    family: 'health',
    quickAnswer:
      'Getting burial insurance with asthma is usually easier than people think. Carriers often consider asthma a lower-risk condition, especially when it’s well managed, so many people still qualify for burial insurance with immediate coverage. Underwriters look at how often you have attacks, which medications you use, and whether you’ve been hospitalized. Severe or uncontrolled asthma could mean higher premiums or a waiting period policy.',
  },
  '/burial-insurance/autism/': {
    crumb: 'Autism Burial Insurance',
    family: 'health',
    quickAnswer:
      'Autism doesn’t automatically disqualify you from burial insurance. Carriers look at independence, stability, and overall health, not just the diagnosis. Many people with mild or well-managed autism can qualify for immediate coverage at normal rates. More complex cases may be limited to higher-cost options or guaranteed issue policies with waiting periods.',
  },
  '/burial-insurance/basal-cell-squamous-cell-carcinoma/': {
    family: 'health',
    crumb: 'Basal Cell & Squamous Cell Carcinoma',
    quickAnswer:
      'Treated basal cell and squamous cell skin cancers generally don’t prevent first-day burial insurance coverage. Many final expense applications, including Aetna’s, Aflac’s and Mutual of Omaha’s, leave these skin cancers out of their cancer questions, so insurers treat them very differently from melanoma or internal cancers. An active lesion, a scheduled removal or pending treatment can affect your eligibility, so it is usually best to finish treatment first. Repeat occurrences are usually manageable, but some carriers ask about multiple cancer occurrences during your lifetime.',
  },
  '/burial-insurance/bathing-disability-adl/': {
    family: 'health',
    crumb: 'Help with Bathing',
    quickAnswer:
      'If another person currently helps you bathe, guaranteed acceptance burial insurance is the only option among the plans this site recommends. Plans with health questions decline applicants who currently need help with bathing or any other activity of daily living (ADL). Guaranteed acceptance asks no health questions but has a two-year waiting period for the full natural-death benefit: a natural death during that time returns your premiums plus the interest set by the contract, typically 7% to 10%, while a covered accidental death can pay the full benefit right away.',
  },
  '/burial-insurance/bipolar-disorder/': {
    crumb: 'Bipolar Disorder',
    family: 'health',
    quickAnswer:
      'Bipolar disorder doesn’t automatically disqualify you from burial insurance. Coverage is often available if you’re consistent with treatment and haven’t had recent severe episodes, because insurance companies look at medication use, hospital history and overall stability, not just the diagnosis. If everything is controlled, you may qualify for immediate first-day coverage at reasonable rates. If not, you may be pushed into higher-cost plans with waiting periods.',
  },
  '/burial-insurance/bladder-cancer/': {
    crumb: 'Bladder Cancer',
    family: 'health',
    quickAnswer:
      'Burial insurance is still available to many people with bladder cancer, especially when the cancer was early-stage and treated successfully. Insurance companies focus on recurrence risk, stability and time since treatment, not just the diagnosis, and many require around 2 years cancer-free before offering better coverage options. If you currently have bladder cancer, are in remission or are in treatment, you need a guaranteed acceptance policy, which has a two-year waiting period.',
  },
  '/burial-insurance/blind/': {
    crumb: 'Burial Insurance for the Blind',
    family: 'health',
    quickAnswer:
      'Blindness alone usually isn’t treated as a high-risk factor by burial insurance companies, so many blind applicants still qualify for whole life burial coverage. Underwriters focus on your overall health, any underlying condition, and how stable it is, and your options narrow if you need help with activities of daily living such as bathing or dressing. Some blind applicants qualify for first-day coverage with no waiting period, while others may be pushed into higher-priced guaranteed issue plans.',
  },
  '/burial-insurance/blood-cancer-leukemia/': {
    crumb: 'Leukemia Burial Insurance',
    family: 'health',
    quickAnswer:
      'Burial insurance is available with leukemia or another blood cancer, but insurers don’t treat remission as being declared cured. If you currently have leukemia, are in remission, or receive ongoing treatment, including maintenance therapy, you need a guaranteed acceptance plan with a two-year waiting period. Once your doctor declares you cancer-free and you pass the insurance company’s cancer-free period, often two years, you can qualify for first-day coverage.',
  },
  '/burial-insurance/blood-clot/': {
    family: 'health',
    quickAnswer:
      'A blood clot doesn’t automatically disqualify you from burial insurance. Insurers view clots treated with medication alone more favorably than clots that needed circulatory surgery, and many people in that situation can qualify for first-day coverage with some insurance companies. After clot surgery such as a thrombectomy, the best options usually open up two years after the procedure, so a recent surgery often means a graded plan or guaranteed issue. A graded plan gives first-day benefits, not full first-day coverage.',
  },
  '/burial-insurance/brain-cancer/': {
    crumb: 'Brain Cancer Burial Insurance',
    family: 'health',
    quickAnswer:
      'You can get burial insurance with brain cancer, and your treatment stage decides which plan. If you currently have brain cancer or are in remission, you need a guaranteed acceptance plan, which has a two-year waiting period before the full natural-death benefit pays. Remission is not the same as being cured. After treatment ends and your doctor documents a cure, certain companies may consider first-day coverage, depending on your state and your tumor type.',
  },
  '/burial-insurance/brain-tumor/': {
    crumb: 'Brain Tumor Burial Insurance',
    family: 'health',
    quickAnswer:
      'Burial insurance is still available in many cases with a brain tumor, depending on the tumor type, treatment, and time since diagnosis. Insurance companies look closely at whether the tumor was removed, whether symptoms continue, and how stable your health is today. If the tumor is benign and treatment ended over two years ago, first-day coverage is usually available. If the tumor is active or cancerous, a guaranteed-approval policy with a 2-year waiting period is still an option.',
  },
  '/burial-insurance/breast-cancer/': {
    crumb: 'Breast Cancer Burial Insurance',
    family: 'health',
    quickAnswer:
      'Burial insurance is still available for many people with breast cancer, and the deciding factor is how long you’ve been cancer-free. Most insurance companies require at least 24 months cancer-free before offering first-day coverage. If your diagnosis is recent or treatment is ongoing, you’ll likely be limited to higher-cost policies with waiting periods.',
  },
  '/burial-insurance/burial-insurance-arthritis/': {
    crumb: 'Arthritis',
    family: 'health',
    quickAnswer:
      'Yes. Burial insurance with arthritis is usually easier to get than people expect, especially when the condition is mild or well-controlled. Taking arthritis medication won’t keep you from securing the best policy, and most applicants with arthritis who can handle daily activities on their own still qualify for a level death benefit plan with first-day coverage. If severe arthritis means you need another person’s help with bathing, dressing, eating, toileting or transferring, first-day coverage isn’t available, and you need guaranteed acceptance coverage with a two-year waiting period.',
  },
  '/burial-insurance/burial-insurance-with-diverticulitis/': {
    crumb: 'Diverticulitis',
    family: 'health',
    quickAnswer:
      'Ordinary, controlled diverticulitis generally isn’t a major underwriting issue, and most people with it can qualify for a level death benefit burial insurance plan with first-day coverage. Recent severe flare-ups, hospital stays or complications can limit your options, depending on the insurance company, your state and your other health history. If a doctor has recommended surgery, such as a bowel resection, it’s usually best to complete it, recover and get medical clearance before applying for first-day coverage. Approval is never automatic, so comparing insurance companies matters.',
  },
  '/burial-insurance/burial-insurance-with-gout/': {
    crumb: 'Burial Insurance With Gout',
    family: 'health',
    quickAnswer:
      'Yes. Burial insurance with gout is one of the easier approvals: gout by itself is usually a non-issue, so most people qualify for a first-day coverage, level death benefit plan with no waiting period. What matters is everything around it. If severe gout means you need help with daily activities such as bathing or dressing, guaranteed issue coverage is your only option, at a higher premium and with a two-year waiting period.',
  },
  '/burial-insurance/cancer/': {
    crumb: 'Cancer Burial Insurance',
    family: 'health',
    quickAnswer:
      'Most carriers use a 24-month lookback, and some use three years: once you’ve been cancer-free and treatment-free for that period, you can qualify for a level policy that pays in full from day one, depending on your cancer type and state. If your treatment ended 12 to 24 months ago, some carriers may offer a graded plan. With active cancer, in remission, or still in treatment, including daily maintenance pills, before your doctor documents a cure, guaranteed acceptance with a two-year waiting period for natural death is the only coverage you qualify for. Medication you keep taking after a documented cure, such as hormone therapy, is treated differently by each company, and basal and squamous cell skin cancers are underwritten as their own category.',
  },
  '/burial-insurance/cardiomyopathy/': {
    family: 'health',
    quickAnswer:
      'Yes. Your burial insurance options with cardiomyopathy depend heavily on how stable it is and when you apply. If your cardiomyopathy is stable, you follow your treatment and you\'ve had no recent complications, you may qualify for first-day coverage. If it\'s recent or severe, most companies will limit you to plans with a two-year waiting period or higher premiums. With two hospital stays in the past two years, first-day coverage might be hard to get, but guaranteed issue coverage is always available.',
  },
  '/burial-insurance/cbd-oil/': {
    crumb: 'CBD Oil Users',
    family: 'health',
    quickAnswer:
      'Yes. CBD itself, especially THC-free products, usually doesn’t affect burial insurance approval or rates much, and most final expense carriers never ask about it. What underwriters price is the health condition you use CBD for. With a minor condition and otherwise good health, you can qualify for first-day coverage on a level death benefit plan. With a severe condition such as a recent cancer diagnosis or terminal illness, you’ll be declined for first-day coverage, but you can still get guaranteed issue coverage with a two-year waiting period.',
  },
  '/burial-insurance/cerebral-palsy/': {
    crumb: 'Cerebral Palsy',
    family: 'health',
    quickAnswer:
      'Yes. Approval depends on how independent and stable your cerebral palsy is today: carriers weigh your ability to walk, handle daily tasks and manage your health, not just the diagnosis. Many people with mild or controlled cerebral palsy can qualify for immediate first-day coverage. If mobility is limited or you need help, you may be pushed into higher-cost plans with waiting periods. If your mobility is very limited, a guaranteed issue plan accepts everyone, with a two-year waiting period.',
  },
  '/burial-insurance/cervical-cancer/': {
    crumb: 'Cervical Cancer',
    family: 'health',
    quickAnswer:
      'Yes. Approval depends on timing, stage and recovery, and carriers care most about how long it’s been since treatment ended. Most of the best insurance companies want more than two years since you were last diagnosed or treated before offering first-day coverage. Some carriers may offer immediate protection sooner if you’ve been declared cancer-free. If you’re in treatment now, a guaranteed issue plan still covers you, with a two-year waiting period.',
  },
  '/burial-insurance/chronic-bronchitis/': {
    family: 'health',
    quickAnswer:
      'Many people with chronic bronchitis can get burial insurance, and some companies accept uncomplicated, stable chronic bronchitis for first-day coverage. Severity, how often you use oxygen, your medications, recent hospital stays and your other health conditions determine whether you may qualify for first-day coverage or need a graded, modified or guaranteed issue plan. If you’re in the hospital now or have a test or procedure pending, it’s usually best to finish and recover before you apply.',
  },
  '/burial-insurance/cirrhosis/': {
    family: 'health',
    quickAnswer:
      'Yes, but it depends on how severe your cirrhosis is and how well it’s managed. If it’s stable and you’re following treatment, you may still qualify for first-day coverage with some companies, though most companies won’t offer first-day coverage if you’re still actively drinking. Advanced or recent cirrhosis will likely limit you to graded or guaranteed issue plans with a two-year waiting period. If you’ve been told you need a liver transplant, guaranteed issue might be your only option.',
  },
  '/burial-insurance/colorectal-cancer/': {
    family: 'health',
    quickAnswer:
      'Yes, but your options depend heavily on timing and your current health. If you have colorectal cancer now, are in remission or are in active treatment, first-day coverage isn’t available, so you need guaranteed acceptance coverage, which has a two-year waiting period and a higher premium. Colorectal cancer survivors can qualify for first-day coverage once they’ve been cancer-free and treatment-free for at least two years.',
  },
  '/burial-insurance/congestive-heart-failure/': {
    crumb: 'CHF Burial Insurance',
    family: 'health',
    quickAnswer:
      'People with congestive heart failure can get burial insurance, but most companies decline CHF for first-day coverage. If your CHF is controlled and it’s your only significant health issue, a very limited number of companies in certain states may offer first-day coverage; otherwise, a graded, modified or guaranteed issue plan with a waiting period is more likely. Your medications, including nitrates, any heart procedures, recent hospital stays and other health conditions all affect your options.',
  },
  '/burial-insurance/continence-activities-of-daily-living-adl/': {
    family: 'health',
    crumb: 'Help with Continence',
    quickAnswer:
      'Needing another person’s help with toileting or transferring is an activity of daily living (ADL) limitation, and for the options recommended on this site that means guaranteed acceptance burial insurance only. Guaranteed acceptance plans ask no health questions but carry a 2-year waiting period: a natural death during that time refunds premiums plus a contract-set extra amount, typically 7% to 10%, while a covered accidental death can pay the full benefit. Occasional leakage, absorbent underwear or a catheter you manage yourself is not the same as needing another person’s help with toileting, so your options then depend on your health and each company’s application questions.',
  },
  '/burial-insurance/coronary-artery-disease/': {
    crumb: 'Coronary Artery Disease',
    family: 'health',
    quickAnswer:
      'Many people with coronary artery disease can get burial insurance, and stable applicants often qualify for first-day coverage. After a heart attack, stent or bypass, many companies use a lookback of about 24 months before offering first-day coverage, though other companies use different rules. Until then, you may be offered a graded or modified plan, be postponed, or need guaranteed issue. If coronary artery disease is your only significant condition, certain companies in some states may offer first-day coverage sooner if you otherwise qualify.',
  },
  '/burial-insurance/crohns-disease/': {
    crumb: 'Crohn’s Disease',
    family: 'health',
    quickAnswer:
      'Many people with controlled Crohn’s disease can qualify for first-day burial insurance, and some insurance companies don’t ask about Crohn’s on the application at all. A recent colectomy or other surgery, a recent hospitalization, or complications can limit your options, and some companies will want two years to pass after surgery before offering a level death benefit plan. In some cases, guaranteed issue burial insurance with a waiting period is the only option. Your other health conditions also matter.',
  },
  '/burial-insurance/cystic-fibrosis/': {
    crumb: 'Cystic Fibrosis',
    family: 'health',
    quickAnswer:
      'Yes. It comes down to how stable your cystic fibrosis is right now. Some people still qualify for whole life insurance with immediate coverage, and you may qualify for first-day coverage if you don’t use supplemental oxygen daily. Cystic fibrosis medications won’t make you ineligible. If you use supplemental oxygen or have other medical conditions, you’ll qualify for guaranteed issue coverage, which carries higher premiums and a two-year waiting period.',
  },
  '/burial-insurance/dementia-alzheimers/': {
    crumb: 'Dementia and Alzheimer’s',
    family: 'health',
    quickAnswer:
      'Once someone has been diagnosed with dementia or Alzheimer’s, guaranteed acceptance burial insurance is the only option; first-day and graded plans are not available. Guaranteed acceptance plans ask no health questions, so memory medications such as Aricept or Namenda don’t block approval. They carry a 2-year waiting period: a natural death in that time refunds the premiums plus a contract-set extra amount, typically 7% to 10%, while a covered accidental death can pay the full benefit. The person must still be able to understand and sign the application, so applying early matters.',
  },
  '/burial-insurance/depression/': {
    crumb: 'Depression',
    family: 'health',
    quickAnswer:
      'Yes. Getting burial insurance with depression is usually much easier than people think. Most policies don’t treat depression as a major issue if it’s controlled and you’re functioning normally day to day, and many people still qualify for first-day coverage with no waiting period. Staying consistent with common antidepressants such as Zoloft or Lexapro is viewed positively. The real factors are severity, medications, and whether you’ve been hospitalized; if you’re not stable, your choices narrow.',
  },
  '/burial-insurance/diabetes/': {
    family: 'health',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'Getting burial insurance with diabetes is very doable. Burial insurance and whole life carriers look closely at your A1C levels, diabetes medications and how well your condition is managed. If your diabetes is stable, you can often qualify for first-day coverage at decent rates. If it’s uncontrolled or comes with complications such as neuropathy, retinopathy or nephropathy, you’ll likely be pushed into higher-cost plans or waiting periods.',
  },
  '/burial-insurance/diabetic-amputation/': {
    family: 'health',
    quickAnswer:
      'Getting burial insurance after a diabetic amputation is possible, and timing is the most critical factor. Insurers see an amputation as a sign of long-term circulation and diabetes complications. If your surgery was recent or you’re still recovering, most companies will push you into a plan with a 2-year waiting period. If it was more than 24 months ago and your health is stable, you may still qualify for first-day coverage with the right company.',
  },
  '/burial-insurance/diabetic-coma/': {
    family: 'health',
    quickAnswer:
      'You can get burial insurance after a diabetic coma, but insurers flag it hard because it suggests your diabetes may be unstable, so underwriters focus on your last two years. If your last coma was more than two years ago and your diabetes is stable, carriers like Family Benefit Life and Trinity Life offer first-day coverage. If the coma happened within the last 24 months, you’ll usually face a waiting period of up to two years.',
  },
  '/burial-insurance/diabetic-insulin-shock/': {
    family: 'health',
    quickAnswer:
      'Burial insurance is still possible after diabetic insulin shock, but a recent episode is a serious underwriting factor. If your last episode was more than about two years ago and your diabetes is stable, you may qualify for first-day coverage. After a more recent episode, certain companies in some states may still offer first-day coverage; otherwise a graded, modified or guaranteed issue plan may apply. Hospital stays, other diabetic complications and diabetes medications all affect the outcome, so approval is never guaranteed.',
  },
  '/burial-insurance/diabetic-nephropathy/': {
    crumb: 'Diabetic Nephropathy',
    family: 'health',
    quickAnswer:
      'Burial insurance with diabetic nephropathy depends on how advanced the kidney damage is and how stable your health has been. Mild, controlled nephropathy may still qualify for first-day coverage, which only a few insurance companies offer. Advanced or recent nephropathy will likely limit you to plans with a 2-year waiting period or higher premiums. Carriers judge stability by checking your prescriptions for dosage changes and any hospital stays in the last 24 months.',
  },
  '/burial-insurance/diabetic-neuropathy/': {
    crumb: 'Diabetic Neuropathy',
    family: 'health',
    quickAnswer:
      'Diabetic neuropathy is difficult to underwrite, but you can still get burial insurance. A limited number of companies in some states may offer first-day coverage, depending on how stable your diabetes is and your other health issues; many other carriers offer a graded or modified plan, and guaranteed issue remains an option. Gabapentin or Lyrica alone doesn’t prove diabetic neuropathy, but when those drugs appear alongside diabetes medications, insurers may look into it.',
  },
  '/burial-insurance/diabetic-retinopathy/': {
    crumb: 'Diabetic Retinopathy',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with diabetic retinopathy, and it isn’t a reason for a flat-out denial. If your condition is stable, one insurance company may offer first-day coverage for this complication. If you also take anxiety or depression medications, a graded plan from Guarantee Trust Life is the backup. If retinopathy is your only major concern, skip guaranteed issue plans: you can often get immediate coverage without a two-year wait.',
  },
  '/burial-insurance/dialysis-patients/': {
    crumb: 'Dialysis Patients',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance on dialysis. Most life insurance companies won’t offer immediate coverage to dialysis patients, but one insurance company may approve them for first-day coverage in certain states, depending on eligibility, such as being under a doctor’s care and taking prescribed medications. If you don’t qualify, a guaranteed acceptance policy asks no health questions but has a two-year waiting period: a natural death in that time returns the premiums paid plus an additional amount set by the policy, typically 7% to 10%.',
  },
  '/burial-insurance/disability/': {
    crumb: 'Burial Insurance With Disability',
    family: 'health',
    quickAnswer:
      'You can get burial insurance with a disability, and collecting Social Security Disability Insurance (SSDI) or VA disability benefits is not an automatic denial. Your options depend on what caused your disability and how it limits you. Many applicants with chronic pain, diabetes, mental health conditions or heart conditions can qualify for first-day coverage. If you currently need another person’s help with activities of daily living, such as bathing, dressing or eating, guaranteed issue burial insurance with a two-year waiting period is your option.',
  },
  '/burial-insurance/disabled-persons/': {
    crumb: 'Disabled Persons',
    family: 'health',
    quickAnswer:
      'Burial insurance for disabled persons is more accessible than most people think. Most final expense companies don’t treat a disability itself as a problem unless you need another person’s help with daily activities like eating, bathing, dressing, toileting or transferring. With a stable disability, you may qualify for immediate coverage with simple health questions and no medical exam. If you need help with any of those activities, you need a guaranteed acceptance plan, which costs more and has a two-year waiting period for natural death.',
  },
  '/burial-insurance/down-syndrome/': {
    crumb: 'Down Syndrome',
    family: 'health',
    quickAnswer:
      'Guaranteed acceptance burial insurance is the option for someone with Down syndrome, because insurance companies don’t offer first-day or graded coverage for Down syndrome. A guaranteed acceptance plan asks no health questions but has a two-year waiting period: a natural death during that time refunds the premiums paid plus an additional amount set by the policy, typically 7% to 10%, and the full benefit is paid after that. The person being insured must be able to understand and sign the application.',
  },
  '/burial-insurance/drug-abuse-treatment/': {
    crumb: 'Drug Abuse Treatment',
    family: 'health',
    quickAnswer:
      'If you currently use drugs, are in treatment, or were treated within the last two years, guaranteed issue burial insurance is usually your option, with a two-year waiting period for natural death. About two years clean is a common benchmark for first-day coverage, and some companies want up to five years after hard-drug use. Your treatment history, hospitalizations, relapses and other health conditions still matter, so answer every drug and treatment question honestly.',
  },
  '/burial-insurance/drug-alcohol-abuse/': {
    family: 'health',
    quickAnswer:
      'Current or recent drug or alcohol abuse usually means guaranteed issue burial insurance, with a two-year waiting period for natural death. About two years sober and out of treatment is a common benchmark for first-day coverage, but some companies require longer. Two years sober doesn’t guarantee approval: maintenance medications, organ damage, hospitalizations and other health conditions still count. An honest application protects your family’s claim.',
  },
  '/burial-insurance/eating-activities-of-daily-living-adl/': {
    family: 'health',
    crumb: 'Help with Eating',
    quickAnswer:
      'If you currently need another person’s help to eat, guaranteed issue burial insurance is your only option. Policies with health questions decline applicants who need help with eating or any other activity of daily living. Guaranteed issue asks no health questions, but it costs more and has a two-year waiting period for a natural cause of death; after those two years, it pays 100% of the death benefit for any cause.',
  },
  '/burial-insurance/emphysema/': {
    crumb: 'Emphysema Burial Insurance',
    family: 'health',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'Burial insurance with emphysema depends on how advanced and stable the disease is. If your symptoms are mild and well-managed, you may still qualify for burial insurance or whole life with immediate, first-day coverage. If your emphysema is severe or requires 24/7 oxygen, you’ll likely be pushed into a higher-cost graded plan, which limits what it pays during its first years, or a guaranteed acceptance plan with a two-year waiting period for natural death. Not all insurance companies treat emphysema the same, so comparing carriers matters.',
  },
  '/burial-insurance/endocarditis-heart-infection/': {
    crumb: 'Endocarditis Burial Insurance',
    family: 'health',
    quickAnswer:
      'You can get burial insurance after endocarditis, but timing decides the plan. With an active heart infection, guaranteed issue burial insurance with a two-year waiting period is your option. Many insurers look back 12 to 24 months after treatment, so a recent infection may mean a graded or modified plan instead of first-day coverage. Once you have finished treatment, recovered and been cleared by your doctor, first-day coverage may become available, depending on your state, the insurance company and your other health conditions.',
  },
  '/burial-insurance/epilepsy-seizures/': {
    crumb: 'Epilepsy Burial Insurance',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with epilepsy or seizures, and how well the condition is managed matters most. Insurers look at seizure type, seizure frequency and the time since your last seizure. If your seizures are controlled and it’s been a while, you may qualify for first-day coverage at better prices. If they’re frequent or recent, you’ll likely face higher premiums or a waiting period plan. If you need help dressing or bathing, a guaranteed issue plan is the only way to protect your family.',
  },
  '/burial-insurance/esophageal-cancer/': {
    crumb: 'Esophageal Cancer Burial Insurance',
    family: 'health',
    quickAnswer:
      'Burial insurance with esophageal cancer depends almost entirely on timing and recovery. While you’re fighting the disease or undergoing chemotherapy, you must use a guaranteed issue plan, which pays out fully after two years. Once a doctor declares you cured, certain companies may offer a rare chance at first-day coverage. Most major carriers require a 24-month treatment-free period before offering their best plans.',
  },
  '/burial-insurance/fatty-liver-disease/': {
    crumb: 'Fatty Liver Disease',
    family: 'health',
    quickAnswer:
      'Mild, uncomplicated fatty liver disease may qualify for first-day burial insurance coverage through certain insurance companies, depending on how each one asks about liver disease and on your other health conditions. Cirrhosis or other advanced liver disease makes first-day coverage much harder to get, and you may be offered a graded or modified plan, or guaranteed issue, instead. With alcohol-related fatty liver, if you still drink or abused alcohol within the last two years, guaranteed issue whole life insurance is usually your best option.',
  },
  '/burial-insurance/fibromyalgia/': {
    crumb: 'Fibromyalgia',
    family: 'health',
    quickAnswer:
      'Burial insurance with fibromyalgia is usually easier to get than people expect. Most burial insurance companies don’t ask about fibromyalgia, and insurers weigh how it affects your daily life more than the diagnosis itself. Mild or moderate fibromyalgia still qualifies for a level, first-day coverage plan with no two-year waiting period. If fibromyalgia keeps you from daily activities such as bathing or dressing, guaranteed issue insurance with a two-year waiting period is the only option.',
  },
  '/burial-insurance/for-smokers/': {
    family: 'health',
    crumb: 'Smokers',
    quickAnswer:
      'Smokers can get burial insurance, and you don’t have to quit to qualify. Most insurance companies charge tobacco users higher premiums, but some don’t, so comparing insurance companies matters. Most insurers look at tobacco or nicotine use in the last 12 months, but what counts varies: some include chewing tobacco, vaping and nicotine products, and some exclude occasional cigar or pipe use. After 12 months tobacco-free, most insurance companies offer nonsmoker rates. Always answer the tobacco question honestly.',
  },
  '/burial-insurance/graves-disease/': {
    crumb: 'Graves’ Disease',
    family: 'health',
    quickAnswer:
      'Yes, most people with Graves’ disease can get burial insurance, and uncomplicated, well-controlled Graves’ disease generally does not stand in the way of first-day coverage. Taking thyroid medications such as methimazole does not automatically lead to a denial, although some companies look more closely at your prescription history. A recent thyroidectomy may limit you to a graded plan with some companies for a while. Your other health conditions and each company’s underwriting rules still decide which plan you qualify for.',
  },
  '/burial-insurance/heart-attack/': {
    family: 'health',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'Burial insurance after a heart attack comes down to timing and how well your health has stabilized. Carriers look closely at when the heart attack happened, any stents or bypass surgery, and your current heart medications. If it’s been at least 1 to 2 years with no issues, you may qualify for immediate first-day coverage at better rates. If the heart attack is recent, you’ll likely be pushed into a guaranteed issue plan with higher premiums and a 2-year waiting period.',
  },
  '/burial-insurance/heart-bypass-surgery/': {
    crumb: 'Heart Bypass Surgery',
    family: 'health',
    quickAnswer:
      'Burial insurance after heart bypass surgery depends almost entirely on timing and recovery. Most insurance companies will decline or restrict coverage if the bypass happened within the last 12 months, and you’ll often be pushed into a guaranteed issue plan with higher premiums and a 2-year waiting period. You might still get first-day coverage with some companies if you haven’t been hospitalized two or more times in the past two years and the right plan is offered where you live.',
  },
  '/burial-insurance/heart-conditions/': {
    family: 'health',
    // Written from the article after its recent-event conflict was resolved
    // (Randy, October 2026).
    quickAnswer:
      'Many people with heart conditions can still get burial insurance, and many heart conditions can qualify for first-day coverage once they’ve been under control for at least 1 to 2 years. After a recent heart event or heart surgery, you’ll likely be limited to a graded plan or a guaranteed issue plan with a waiting period, so your options depend on the condition, its severity, your medications and how recently it happened.',
  },
  '/burial-insurance/heart-disease/': {
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with heart disease, and approval comes down to how stable your condition is today. If your heart disease is well managed and some time has passed since a major event, you may qualify for immediate coverage. If the event is recent or the condition more severe, you’ll likely be placed in a graded or guaranteed issue policy with higher premiums and a 2-year waiting period. No medical exam is needed, just a few basic health questions.',
  },
  '/burial-insurance/heart-failure/': {
    family: 'health',
    quickAnswer:
      'Burial insurance with heart failure is possible, but your options are limited and depend on how serious your condition is. Depending on your health and the plans available in your zip code, you might even get first-day coverage with no waiting period. If you’re currently hospitalized or need another person’s help with bathing, dressing, eating, toileting or transferring, first-day coverage isn’t available, and guaranteed acceptance is the option. Many heart failure applicants end up in guaranteed acceptance plans with higher premiums and a 2-year waiting period.',
  },
  '/burial-insurance/heart-murmur/': {
    crumb: 'Heart Murmur',
    family: 'health',
    quickAnswer:
      'Getting burial insurance with a heart murmur depends on what’s causing the murmur. Most insurance companies treat a heart murmur as a minor health issue. If tests show it’s “innocent,” you can often qualify at normal rates, and immediate first-day coverage is widely available for heart murmurs. If the murmur is tied to valve problems or other heart issues, your options narrow and premiums go up.',
  },
  '/burial-insurance/heart-surgery/': {
    crumb: 'Heart Surgery',
    family: 'health',
    quickAnswer:
      'Getting burial insurance after heart surgery depends heavily on timing and recovery. If your surgery was more than 2 years ago and you’ve stayed stable, you can qualify for a level plan with no waiting period. If it was within the last 2 years, most companies will either decline you or make you wait. One insurance company does offer first-day coverage after recent heart surgery if your doctor has medically cleared and released you, you’re stable, you meet its other underwriting requirements, and it is available in your state. While a heart procedure is still pending, you can’t qualify for a standard plan until it’s done.',
  },
  '/burial-insurance/hepatitis-b/': {
    crumb: 'Hepatitis B',
    family: 'health',
    quickAnswer:
      'Getting burial insurance with hepatitis B depends on how recent your diagnosis is and whether you’re still in treatment. If your treatment ended over 2 years ago and your condition is stable, you may qualify for first-day coverage at better rates. If you were diagnosed in the last two years and are still in treatment, your best option is a first-day benefit plan, which covers you from the first day but phases in the death benefit over time.',
  },
  '/burial-insurance/hepatitis-c/': {
    crumb: 'Hepatitis C',
    family: 'health',
    quickAnswer:
      'Getting burial insurance with hepatitis C depends on your current liver health and treatment status. If your treatment is completed and you’ve been virus-free for at least two years, you can qualify for a first-day coverage plan. If you were diagnosed in the last two years and are still in treatment, your best option is a plan that covers you from the first day but phases in the death benefit over time. Liver damage such as cirrhosis makes a higher-cost policy with a waiting period more likely.',
  },
  '/burial-insurance/high-blood-pressure/': {
    family: 'health',
    crumb: 'High Blood Pressure',
    quickAnswer:
      'Yes. Most people with high blood pressure (hypertension) can get burial insurance, and many who take their blood pressure medication and follow their doctor’s advice qualify for first-day coverage with no waiting period. Even uncontrolled high blood pressure does not automatically mean guaranteed issue. Several medications, readings that stay high, recent hospitalizations, and related heart, kidney, or stroke history can make underwriting harder. If uncontrolled high blood pressure is your only significant health issue, first-day coverage may be available through certain companies in some states.',
  },
  '/burial-insurance/high-cholesterol/': {
    family: 'health',
    quickAnswer:
      'Burial insurance with high cholesterol is usually easier to get than people think. Most insurance companies don’t ask about high cholesterol or cholesterol medications such as statins, so it often won’t stop you from qualifying. Your best option is a first-day coverage plan with no waiting period. If high cholesterol caused a recent stroke, most companies won’t approve first-day coverage until two years have passed.',
  },
  '/burial-insurance/hodgkins-disease/': {
    crumb: 'Hodgkin’s Disease',
    family: 'health',
    quickAnswer:
      'Burial insurance with Hodgkin’s disease depends heavily on how long you’ve been cancer-free. After at least two years cancer-free and treatment-free, you can qualify for first-day coverage. Some specialized carriers may consider you for immediate benefits as soon as your doctor officially declares you cancer-free. If you currently have Hodgkin’s disease, are in remission, or are still in chemotherapy or radiation, you need a guaranteed acceptance policy, which has a two-year waiting period for natural death.',
  },
  '/burial-insurance/hospice-patients/': {
    family: 'health',
    crumb: 'Hospice Patients',
    quickAnswer:
      'Hospice patients can’t qualify for first-day burial insurance, so guaranteed acceptance is the only option. Guaranteed acceptance plans accept you without health questions, but the full natural-death benefit has a two-year waiting period. If death from natural causes happens during that time, your family receives the premiums paid plus an extra amount set by the contract, typically 7% to 10%, not the full benefit. When life expectancy is much shorter than two years, we generally don’t recommend buying a new policy, and savings or a prepaid funeral plan may make more sense.',
  },
  '/burial-insurance/huntingtons-disease/': {
    crumb: 'Huntington’s Disease',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with Huntington’s disease, but many insurance companies decline an application once there is a diagnosis. A small number of companies may offer first-day coverage, and some applicants with early, stable symptoms may qualify for a graded plan. Your options depend on the insurance company, your state, your symptoms, recent hospital stays and your other health conditions. If you need help with daily activities like bathing or eating, guaranteed issue burial insurance is the option, with a two-year waiting period for natural death.',
  },
  '/burial-insurance/insulin-diabetics/': {
    crumb: 'Insulin-Dependent Diabetics',
    family: 'health',
    quickAnswer:
      'Yes, most insulin-dependent diabetics can still get burial insurance, and many with well-controlled diabetes qualify for first-day coverage. Diabetic complications such as neuropathy, retinopathy, nephropathy and dialysis are serious underwriting factors that narrow your options. Some complications do not automatically mean guaranteed acceptance, because a limited number of insurance companies may offer first-day coverage in some states, depending on your full medical picture. If you need another person’s help with bathing, dressing, eating, toileting or transferring, you need guaranteed acceptance, and if you are on dialysis, guaranteed acceptance is often the practical option.',
  },
  '/burial-insurance/kidney-disease/': {
    crumb: 'Kidney Disease',
    family: 'health',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'Burial insurance with kidney disease depends on how advanced your condition is and how stable your health has been. If your kidney disease is in its early stages and well managed, you may still qualify for first-day coverage, depending on your zip code. Guaranteed issue plans ask no health questions but have a two-year waiting period for health-related causes of death.',
  },
  '/burial-insurance/leukemia/': {
    crumb: 'Leukemia',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with leukemia, but what you qualify for depends on where you are in treatment. If you currently have leukemia, are in remission or are on maintenance treatment, you need guaranteed acceptance coverage, which has a two-year waiting period. Remission is not the same as being declared cancer-free. Once your doctor declares you cancer-free and the insurance company’s lookback period has passed, often two years and sometimes three, you can qualify for first-day coverage.',
  },
  '/burial-insurance/liver-disease-liver-disorder/': {
    crumb: 'Liver Disease Burial Insurance',
    family: 'health',
    quickAnswer:
      'Burial insurance with liver disease depends on how serious your liver condition is and how well it’s controlled. Insurers review your diagnosis, liver test results such as ALT and AST, your medications, and whether your condition is stable or getting worse. If your liver disease is mild or managed, you may still qualify for first-day coverage. If it’s severe or recent, you’ll likely be pushed into a guaranteed issue plan with higher premiums and a 2-year waiting period.',
  },
  '/burial-insurance/liver-disease/': {
    crumb: 'Liver Disease Options',
    family: 'health',
    quickAnswer:
      'Burial insurance with liver disease is possible, but your options depend on how serious your liver condition is and how stable your health has been. If your liver disease is mild or well-controlled, you may still qualify for first-day coverage with no medical exam, just a few health questions. If it’s advanced, you’ll likely be limited to guaranteed issue plans with a 2-year waiting period.',
  },
  '/burial-insurance/lou-gehrigs-disease-als/': {
    crumb: 'ALS Burial Insurance',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with ALS (Lou Gehrig’s disease), but most insurance companies are highly restrictive, and guaranteed issue is generally the practical option. Guaranteed issue plans ask no health questions, but the full natural-death benefit has a two-year waiting period, while a covered accidental death can pay in full from day one. A very limited first-day exception may exist through certain companies in some states, depending on your other health conditions, but it is not widely available. Applying soon after your ALS diagnosis starts the waiting period sooner.',
  },
  '/burial-insurance/lung-cancer/': {
    crumb: 'Lung Cancer Burial Insurance',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with lung cancer, but timing and treatment status matter most. If your lung cancer is active, in remission, or still being treated, you need guaranteed acceptance coverage, which has a two-year waiting period. Remission is not the same as being declared cancer-free. Once your doctor declares you cancer-free and the company’s lookback period has passed, often two years and sometimes longer, you can qualify for first-day coverage. Surgery alone does not guarantee immediate coverage, and other conditions such as COPD still matter.',
  },
  '/burial-insurance/lung-disease/': {
    crumb: 'Lung Disease Burial Insurance',
    family: 'health',
    quickAnswer:
      'Yes, many people with lung disease such as COPD or emphysema can get burial insurance, and those with mild, controlled lung disease often qualify for first-day coverage. Your options depend on how severe your lung disease is, how often you use oxygen, your medications, recent hospital stays, pending treatment, and your other health conditions. Continuous 24/7 oxygen use usually means guaranteed issue, while occasional or as-needed oxygen is evaluated differently by each company. A recent hospital stay can mean waiting to apply, a graded or modified plan, or guaranteed issue.',
  },
  '/burial-insurance/lupus/': {
    crumb: 'Lupus',
    family: 'health',
    quickAnswer:
      'Yes. Burial insurance with lupus requires no medical exam. If your lupus diagnosis and treatment were more than two years ago, a few companies may offer a level death benefit plan with first-day coverage. If your diagnosis or treatment was within the last two years, a graded or modified plan is usually the best option, so the full death benefit for a natural death is not paid right away. Insurers review your health answers and prescription history, so your type of lupus, your medications, and any complications or hospitalizations all affect which plan and rate you get.',
  },
  '/burial-insurance/marijuana-use/': {
    family: 'health',
    quickAnswer:
      'Yes. Most burial insurance and whole life companies still approve marijuana users, but they look at how often you use marijuana, how you use it, and why. Some insurers may rate you as a non-smoker, while others classify you as a smoker, which can double your premium. If you use marijuana for minor issues and have a stable history, you can often qualify for a level plan that pays the full death benefit from the first payment.',
  },
  '/burial-insurance/medical-marijuana/': {
    crumb: 'Medical Marijuana',
    family: 'health',
    quickAnswer:
      'Medical marijuana doesn’t block you from burial insurance. Insurance companies care less about the marijuana than about the condition you use it for. If you use it for a minor health condition and are otherwise healthy, you can qualify for a level death benefit with first-day coverage, though that depends on the individual company. If it treats a severe condition such as a recent cancer diagnosis or terminal illness, you’ll be declined for first-day coverage, but you can still get guaranteed issue burial insurance with a two-year waiting period for natural causes of death.',
  },
  '/burial-insurance/melanoma-skin-cancer/': {
    family: 'health',
    crumb: 'Melanoma',
    quickAnswer:
      'Yes, you can get burial insurance after melanoma, but timing matters. If you finished melanoma treatment and have been cancer-free for at least two years, many companies may offer first-day coverage, although some look back three years and approval is not automatic. If you are still in treatment or were treated within the last two years, a guaranteed issue plan with a two-year waiting period is usually the option. Underwriters treat melanoma differently from basal cell and squamous cell skin cancers, which generally do not prevent first-day coverage once treated.',
  },
  '/burial-insurance/mental-health-conditions/': {
    crumb: 'Mental Health Conditions',
    family: 'health',
    quickAnswer:
      'Burial insurance with a mental health condition such as depression, anxiety, bipolar disorder or PTSD is usually much easier to get than people think, because insurers weigh stability more than the diagnosis itself. If your condition is managed and you’re living normally, you can often qualify for first-day coverage. Recent psychiatric hospitalizations or severe episodes can narrow your options and raise your premium. If your condition means you need another person’s help with eating, bathing, dressing, toileting or transferring, you need a guaranteed acceptance plan.',
  },
  '/burial-insurance/multiple-myeloma/': {
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with multiple myeloma, but your options depend on your cancer status. If you currently have myeloma, are in remission, or take maintenance medication such as Revlimid, you need a guaranteed acceptance plan with a two-year waiting period, because maintenance therapy and stable lab results are not the same as being cured. After your doctor declares you cancer-free and you have finished all treatment for the company’s lookback period, often two years or more, some companies may offer first-day coverage.',
  },
  '/burial-insurance/multiple-sclerosis/': {
    family: 'health',
    quickAnswer:
      'Burial insurance with multiple sclerosis is still possible, but it depends on how your MS is managed and how recently symptoms have progressed. Insurers look closely at flare-ups, mobility, medications and hospital history. If your MS is stable, some whole life burial insurance plans can offer full coverage from day one. If not, you’ll likely be placed in a policy with a waiting period that delays the payout, and needing another person’s help with bathing, dressing, eating, toileting or transferring means a guaranteed acceptance plan with a two-year waiting period for natural death.',
  },
  '/burial-insurance/muscular-dystrophy/': {
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with muscular dystrophy, and how independent you are matters most. If you handle daily activities on your own, you may qualify for a level plan with first-day coverage through select companies. If you need another person’s help with activities like bathing or dressing, or need permanent home health care for that help, you need guaranteed acceptance coverage with a two-year waiting period. Using a wheelchair or receiving home health care is not automatically the same as needing that help.',
  },
  '/burial-insurance/myelodysplastic-syndrome/': {
    crumb: 'MDS Burial Insurance',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with myelodysplastic syndrome (MDS), and your options depend on your status. If you currently have MDS, are in remission or take maintenance treatment, you need a guaranteed acceptance plan with a two-year waiting period, even when your blood counts are stable, because stable counts are not a cure. If your doctor has documented that you are cancer-free and you pass the company’s lookback period, often two years, some companies may offer first-day coverage.',
  },
  '/burial-insurance/neurological-disorders/': {
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with a neurological disorder, and your options depend on the condition, how stable it is and how independent you are. If your condition is stable and you handle daily activities on your own, you may qualify for first-day coverage at better rates. If you need another person’s help with activities like eating, bathing or dressing, or you have dementia or Alzheimer’s, your option is a guaranteed issue plan with a two-year waiting period. Pending tests or procedures, a current hospitalization and other health conditions can also limit your choices.',
  },
  '/burial-insurance/nursing-home-residents/': {
    family: 'health',
    crumb: 'Nursing Home Residents',
    quickAnswer:
      'A nursing home resident can usually get burial insurance through a guaranteed acceptance plan, the option we recommend, because traditional and first-day plans are not available to nursing home residents. Guaranteed acceptance asks no health questions but costs more, and it pays the full benefit for a natural death only after a two-year waiting period. Before then, it refunds premiums plus an additional amount set by the policy, typically 7% to 10%, which is not automatically better than saving the money yourself. Weigh the premiums against your life expectancy and what your family will need.',
  },
  '/burial-insurance/organ-transplant/': {
    crumb: 'Organ Transplant',
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance after an organ transplant, but most life insurance companies are highly restrictive. Transplant recipients generally need a guaranteed issue plan, which asks no health questions and has a two-year waiting period for natural death, though a covered accidental death can pay the full benefit right away. The one narrow exception: if your transplant was more than five years ago and you otherwise qualify, certain companies in some states may offer first-day coverage. Rejection problems, secondary health issues and pending procedures can still rule that out.',
  },
  '/burial-insurance/ovarian-cancer/': {
    family: 'health',
    quickAnswer:
      'Burial insurance with ovarian cancer depends almost entirely on timing and recovery. With active or recent cancer, most companies will only offer guaranteed issue plans, which cost more and carry a two-year waiting period. Most carriers want you two years free of all cancer treatments before they offer their best “level” rates with first-day coverage, and certain companies may allow first-day coverage once you’re declared cancer-free and cured.',
  },
  '/burial-insurance/overweight-obese/': {
    crumb: 'Overweight and Obese',
    family: 'health',
    quickAnswer:
      'Yes, overweight and obese people can get burial insurance, and weight alone doesn’t automatically rule out first-day coverage or the best rates. Some insurance companies check your height and weight against a build chart, while others never ask about your weight at all. Your options depend on the company, your state and your other health conditions, such as diabetes or heart disease. If you need another person’s help with daily activities like bathing or dressing, guaranteed issue coverage with a two-year waiting period is the option.',
  },
  '/burial-insurance/pacemaker/': {
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with a pacemaker, but insurance companies treat the implant as heart or circulatory surgery. If an implant, battery change or heart test is pending, it’s generally best to complete it before applying for first-day coverage. After your surgery, first-day coverage may be available depending on the company, your state, your other health conditions and any recent hospital stays. Each company uses its own lookback period, so some people with a recent implant are offered a graded, modified or guaranteed issue plan instead.',
  },
  '/burial-insurance/pancreatic-cancer/': {
    family: 'health',
    quickAnswer:
      'Burial insurance with pancreatic cancer is extremely limited. If you’re in treatment or taking medication because the cancer is still present, you’re restricted to a guaranteed acceptance policy with a two-year waiting period. Once a doctor declares you cancer-free, certain companies may offer first-day coverage, and after at least two years cured with no further treatment or medication, carriers such as Aflac and Family Benefit Life become available.',
  },
  '/burial-insurance/paralysis-paralyzed/': {
    crumb: 'Paralysis',
    family: 'health',
    quickAnswer:
      'Burial insurance with paralysis is possible, and your plan options depend on how severe the paralysis is. Carriers focus on whether you can handle daily activities such as eating, bathing and dressing on your own. If you can, you might qualify for a first-day coverage plan with no waiting period. If severe paralysis means you need help with those activities, your best option is guaranteed issue burial insurance, which has a mandatory two-year waiting period.',
  },
  '/burial-insurance/parkinsons-disease/': {
    crumb: 'Parkinson’s Disease',
    family: 'health',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'Burial insurance with Parkinson’s disease depends on how advanced your condition is right now. Carriers weigh severity, progression and whether you still function independently. With mild, stable symptoms, you may still qualify for whole life burial insurance with immediate coverage. If Parkinson’s has progressed, you’re more likely to end up with guaranteed issue burial insurance, which costs more and has a 2-year waiting period.',
  },
  '/burial-insurance/peripheral-vascular-disease-pvd-pad/': {
    family: 'health', crumb: 'Peripheral Vascular Disease',
    quickAnswer:
      'Burial insurance with peripheral vascular disease (PVD or PAD) is more available than most people think, but it depends on how serious and stable your condition is. If you treat PVD with medication only, the best option is a level plan with first-day coverage. After surgery such as angioplasty, bypass or a stent, timing matters: some companies offer first-day coverage once it’s been two years or longer. If your PVD is recent or severe, you’ll likely face higher costs or waiting periods.',
  },
  '/burial-insurance/prion-disease/': {
    crumb: 'Prion Disease',
    family: 'health',
    quickAnswer:
      'Prion disease is one of the most severe conditions you can have when applying for burial insurance. Most life insurance companies won’t offer a first-day coverage plan, so it usually means a guaranteed acceptance plan, which asks no health questions but has a 2-year waiting period. During that period, a covered accidental death can pay 100%, depending on the contract; if you die from an illness, your beneficiary gets your premiums back plus an additional amount set by the policy, typically 7% to 10%.',
  },
  '/burial-insurance/prostate-cancer/': {
    family: 'health',
    quickAnswer:
      'Yes, you can buy burial insurance with prostate cancer, but your options depend on whether the cancer is active, in remission, or medically declared cured. Active prostate cancer, remission, or treatment for cancer that is still present means you need a guaranteed acceptance plan with a two-year waiting period. Hormone therapy by itself does not mean the cancer is active: if your cancer was cured or removed and you still take hormone therapy, each insurance company treats that differently. Once your doctor documents that you’re cancer-free, first-day coverage may become available. After a prostatectomy (surgical removal of the prostate), certain companies may offer it right away, while others want about two years after treatment.',
  },
  '/burial-insurance/ptsd/': {
    family: 'health',
    quickAnswer:
      'Yes, burial insurance with PTSD is more available than most people think, and insurance companies don’t automatically decline you. Most people who manage PTSD with consistent treatment can get first-day coverage with no 2-year waiting period. An inpatient psychiatric stay in the last 2 years may limit your immediate options. If PTSD is so severe that you need help with bathing or dressing, guaranteed issue burial insurance, with its 2-year waiting period, is the logical choice.',
  },
  '/burial-insurance/respiratory-lung-conditions/': {
    family: 'health',
    quickAnswer:
      'Burial insurance with a respiratory or lung condition depends on how serious and stable the condition is. Mild or well-managed conditions, like stable COPD or asthma, may still qualify for immediate coverage. Oxygen use typically triggers a two-year waiting period with most insurers, though some specialty carriers look at why you use oxygen and may offer immediate protection. If your lung condition means you need another person’s help with bathing, dressing, or eating, you need a guaranteed acceptance plan, which has a two-year waiting period for natural death.',
  },
  '/burial-insurance/sarcoma/': {
    crumb: 'Sarcoma Burial Insurance',
    family: 'health',
    quickAnswer:
      'Getting burial insurance with sarcoma depends almost entirely on timing and your treatment status. During sarcoma treatment, you need guaranteed acceptance burial insurance, which has a 2-year waiting period before the full death benefit pays for a natural death. Most carriers require a 24-month wait after treatment for first-day coverage, but one insurance company may offer it much sooner if your doctor officially declares your cancer cured. If your sarcoma has spread to the lungs or other organs, you need a guaranteed acceptance plan.',
  },
  '/burial-insurance/schizophrenia/': {
    crumb: 'Schizophrenia Burial Insurance',
    family: 'health',
    quickAnswer:
      'Burial insurance with schizophrenia is more available than most people think, but it depends on how stable your condition is. If you’ve stayed out of the hospital for at least 24 months and take your medication consistently, first-day “level” plans become available. A psychiatric facility stay within the last two years typically moves you to a graded or guaranteed issue plan with a waiting period. If you need help with daily activities like bathing or dressing, you’ll be placed in guaranteed issue with a 2-year waiting period.',
  },
  '/burial-insurance/scleroderma/': {
    crumb: 'Scleroderma',
    family: 'health',
    quickAnswer:
      'Burial insurance with scleroderma is more available than most people think. Most final expense carriers treat scleroderma on its own as a non-issue, and with minimal to moderate symptoms you’ll easily qualify for a level death benefit plan with first-day coverage. Systemic scleroderma complications can mean higher premiums and possibly a waiting period, and some, such as amputation, chronic kidney failure, or a doctor’s advice to get an organ transplant, leave guaranteed issue burial insurance as your only option.',
  },
  '/burial-insurance/sickle-cell-anemia/': {
    family: 'health',
    crumb: 'Sickle Cell Anemia',
    quickAnswer:
      'Yes, many people with sickle cell anemia or sickle cell trait can get burial insurance, and applicants without major sickle cell complications may qualify for first-day coverage. Recent hospitalizations matter, but each insurance company looks back a different length of time, such as six, twelve, or twenty-four months. Depending on the carrier and your overall condition, a recent hospital stay or serious complications can mean a graded, modified, or guaranteed issue plan instead. A hospitalization years ago does not permanently limit you to guaranteed issue.',
  },
  '/burial-insurance/skin-cancer/': {
    family: 'health',
    quickAnswer:
      'Burial insurance with skin cancer is still available in most cases. Carriers treat basal cell and squamous cell carcinoma as low risk, and once removed they usually qualify for first-day coverage. Melanoma is underwritten more carefully: a melanoma diagnosis within the last 24 months leads many carriers to offer a graded plan with a waiting period, while Stage 0 or Stage 1 melanoma removed more than two years ago can often qualify for first-day coverage. If you’re in active treatment, the recommended option is a guaranteed issue plan with a 2-year waiting period.',
  },
  '/burial-insurance/sleep-apnea/': {
    family: 'health',
    quickAnswer:
      'Sleep apnea usually won’t stop you from getting burial insurance; what matters is how well it’s managed. If you use a CPAP and your health is stable, many carriers will still offer coverage, and consistent CPAP use often earns first-day coverage. Untreated sleep apnea, or sleep apnea tied to obesity or heart problems, raises premiums or narrows your options.',
  },
  '/burial-insurance/stroke-tia/': {
    family: 'health',
    quickAnswer:
      'Burial insurance after a stroke or TIA depends mostly on timing and recovery. If your stroke or TIA was more than 12 to 24 months ago and your health is stable, you may qualify for first-day coverage. After a more recent event, most carriers offer graded or guaranteed issue plans with higher premiums and delayed payouts, though one insurance company may offer first-day coverage. If you have paralysis or need help eating, bathing or dressing, guaranteed issue with a 2-year waiting period is your only option.',
  },
  '/burial-insurance/terminally-ill-patients/': {
    family: 'health',
    quickAnswer:
      'Yes, terminally ill patients can get burial insurance, but guaranteed acceptance coverage with no health questions is the only option. Guaranteed acceptance plans have a two-year waiting period: a covered accidental death can pay the full death benefit right away, while a natural death in the first two years refunds the premiums plus the interest or additional amount the contract specifies, typically 7% to 10%. We can help you get a guaranteed acceptance policy, but we generally don’t recommend buying a new one when death is expected within the two-year waiting period.',
  },
  '/burial-insurance/testicular-cancer/': {
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with testicular cancer, but timing controls your options. Most carriers require you to be 24 months past your last treatment or surgery before they offer level coverage with no waiting period. If your doctor has declared you cured and you’re treatment-free, certain companies may offer first-day coverage right away. If you’re in chemotherapy or radiation now, a guaranteed issue plan, which has a 2-year waiting period, is the best way to get covered while you recover.',
  },
  '/burial-insurance/thyroid-cancer/': {
    family: 'health',
    quickAnswer:
      'Yes, you can get burial insurance with thyroid cancer, but your options depend on whether the cancer is active, in remission, or medically declared cured. Active cancer, remission, or ongoing treatment such as radioactive iodine means you need a guaranteed acceptance plan with a two-year waiting period. After your doctor documents a cure, first-day coverage may be available through certain companies, while others use look-back periods of twelve, twenty-four, or thirty-six months. Your treatment history and the insurance company you choose also shape your options and rates.',
  },
  '/burial-insurance/toileting-activities-of-daily-living-adl/': {
    family: 'health', crumb: 'Help with Toileting',
    quickAnswer:
      'If you need help with toileting or any other activity of daily living (ADL), you won’t qualify for first-day coverage. Every burial insurance company with health questions asks about ADLs, and answering “yes” means a decline for first-day coverage. Your only option is guaranteed issue burial insurance, which has no medical exam or health questions but costs more and has a 2-year waiting period. If you die during the waiting period, your premiums are returned plus interest.',
  },
  '/burial-insurance/traumatic-brain-injury-tbi/': {
    crumb: 'Traumatic Brain Injury',
    family: 'health',
    quickAnswer:
      'Yes, many people with a traumatic brain injury can get burial insurance, and a stable, fully recovered TBI is often no issue for first-day coverage. Your options depend on lasting impairments, treatment and rehabilitation, seizures, hospital stays, and your other health conditions. After a recent or severe injury, some companies may offer only a graded, modified, or guaranteed issue plan, although first-day coverage may still be available through certain companies in some states. If you need help with daily activities like bathing or dressing, guaranteed issue is the option.',
  },
  '/burial-insurance/valvular-heart-disease/': {
    crumb: 'Valvular Heart Disease',
    family: 'health',
    quickAnswer:
      'Yes, many people with valvular heart disease can get burial insurance, and stable, well-managed valve disease may qualify for first-day coverage. Recent valve repair or replacement surgery limits your options with most companies, which may offer a graded, modified, or guaranteed issue plan instead. A narrow first-day option may exist in some states when treatment is complete, you have no other significant health conditions, and your hospital history satisfies the company’s questions. If valve surgery or heart tests are pending, it’s best to finish them before you apply.',
  },
  '/burial-insurance/wheelchair-users/': {
    family: 'health',
    quickAnswer:
      'Yes, wheelchair users can get burial insurance, and using a wheelchair doesn’t automatically mean a waiting period. Temporary or occasional wheelchair users who can walk and handle activities of daily living on their own can often qualify for first-day coverage, and some companies may offer it to full-time wheelchair users too, depending on why you use the wheelchair and your other health conditions. Other companies ask about wheelchair use and may decline. If you need another person’s help with daily activities like bathing, dressing, or transferring, guaranteed issue with a two-year waiting period is the option.',
  },
  '/life-insurance-for-hiv-positive/': {
    family: 'health',
    crumb: 'HIV Positive',
    quickAnswer:
      'Yes, you can get burial insurance if you’re HIV positive, but with the final expense plans we recommend, your option is guaranteed issue whole life coverage with a two-year waiting period. These plans ask no health questions, and none of these companies will offer you first-day coverage if you are HIV positive. A natural death during the waiting period returns the premiums paid plus interest, while a covered accidental death can be paid in full right away.',
  },

  // Review pilot (10 pages, October 2026): representative company-review
  // structures before the wider review rollout. Review pages use the bare
  // company, agency or product name as their breadcrumb label (Randy's review
  // convention), so every entry sets `crumb`.
  '/lumico-burial-insurance-review/': {
    family: 'review',
    crumb: 'Lumico',
    quickAnswer:
      'Lumico burial insurance is no longer available to new buyers. Lumico stopped accepting new applications in late 2024 to early 2025; the Lumico Help Center gives January 8, 2025, and says existing customers are not affected. If you already own a Lumico policy, keep it in force and don’t cancel it until a replacement policy is approved and active. If you’re shopping for burial insurance now, compare plans from other insurance companies, since many of them accept a wide range of health issues.',
  },
  '/aig-life-insurance-company-review/': {
    family: 'review', crumb: 'AIG',
    quickAnswer:
      'AIG’s former life insurance business, now Corebridge Financial, offers three whole life burial plans for ages 50 to 85. SimpliNow Legacy Max is the first-day coverage plan, and it asks a few health questions instead of requiring a medical exam. The graded SimpliNow Legacy plan and the guaranteed issue plan both carry a 2-year waiting period that pays 110% of premiums for a natural death. AIG is expensive for significant health issues, so it’s rarely your best choice.',
  },
  '/oxford-life-burial-insurance-review/': {
    family: 'review',
    crumb: 'Oxford Life',
    quickAnswer:
      'Oxford Life’s Assurance whole life plans offer first-day coverage to applicants who qualify, so Oxford Life can be a good choice if you’re in fairly good health. Its health questions are relatively strict, and we found no graded, modified or guaranteed issue plan from Oxford Life, so applicants who don’t qualify need to look at other insurance companies. In that case, a guaranteed issue plan comes with a two-year waiting period before the full benefit is paid for a natural death.',
  },
  '/royal-neighbors-of-america/': {
    family: 'review', crumb: 'Royal Neighbors of America',
    quickAnswer:
      'Royal Neighbors of America is a legitimate fraternal benefit society rated A (Excellent) by A.M. Best, but its burial insurance is often a poor fit. The Level plan pays the full death benefit from day one, yet tighter underwriting now makes first-day coverage harder to get with common chronic conditions, and healthy applicants often pay more than with other top-rated carriers. The Guaranteed Issue plan has a two-year waiting period and can cost up to 2 or 3 times more than other leading companies.',
  },
  '/lincoln-heritage-funeral-advantage-review/': {
    family: 'review', crumb: 'Lincoln Heritage',
    quickAnswer:
      'Lincoln Heritage sells whole life burial insurance through its Funeral Advantage program, and its captive agents sell only Lincoln Heritage policies, so they can’t compare prices or coverage from other insurance companies. Lincoln Heritage premiums are substantially higher than comparable first-day coverage from competing carriers. Applicants who answer yes to certain significant health questions get a modified plan that limits natural-death benefits for the first two years at ages 50 through 85, or three years under age 50; during those years, a natural death pays back only the premiums paid plus 10%, 20% or 30%, depending on the policy year. Most all applicants can qualify for first-day coverage elsewhere at a lower price.',
  },
  '/mutual-of-omaha-burial-insurance/': {
    family: 'review',
    crumb: 'Mutual of Omaha',
    // The article's own opening paragraph (audit round 2, November 2026).
    quickAnswer:
      'Mutual of Omaha burial insurance is a whole life policy designed to cover final expenses, typically ranging from $2,000 to $50,000. The key difference is how you apply. If you go through an agent and qualify, you can get full coverage from day one with no waiting period. If you apply directly or have certain health issues, you’ll likely be placed into a plan that delays the payout for 2 years and costs more. That’s where most people get it wrong and overpay.',
  },
  '/senior-legacy-life-review/': {
    family: 'review',
    crumb: 'Senior Legacy Life',
    quickAnswer:
      'Senior Legacy Life is not an insurance company, and it doesn’t sell insurance itself: its own website calls it a branded referral network, a dba of MJ Ventures LLC, and says it is not an insurance company or agency. When you call, your information goes to insurance agents who then contact you to sell a final expense or whole life policy, often with possible waiting periods. You see no real prices until an agent calls, which makes comparing burial insurance options hard.',
  },
  '/life-insurance-savings-group-review/': {
    family: 'review',
    crumb: 'Life Insurance Savings Group',
    quickAnswer:
      'Life Insurance Savings Group isn’t an insurance company. It is a SelectQuote marketing brand: its website’s terms say the site is operated by SelectQuote Insurance Services or its affiliates, and its TV commercials promote guaranteed acceptance life insurance. Those plans carry a two-year waiting period, so a natural death in that time returns your premiums plus an additional amount set by the contract instead of the full death benefit. Many people can qualify for first-day coverage at a lower price by comparing several companies through an independent agent.',
  },
  '/trustage-life-insurance-review/': {
    family: 'review',
    crumb: 'TruStage',
    quickAnswer:
      'TruStage can be convenient, with no medical exam and quick decisions, but it isn’t always the best value. TruStage Term Life can look inexpensive at first, but its premium goes up every five years as you enter a new age band, and the coverage ends at age 80. TruStage Whole Life premiums stay level, while the TruStage guaranteed acceptance plan pays back premiums plus 10% for a natural death in the first two years. Compare rates from other companies before you buy.',
  },
  '/americo-life-insurance-quit-smoking-advantage/': {
    family: 'review', crumb: 'Americo Quit Smoking Advantage',
    quickAnswer:
      'Americo’s Quit Smoking Advantage charges smokers non-smoker rates on select final expense policies for the first three years. By the third policy anniversary, you must prove you’ve been nicotine-free for at least 12 straight months with a cotinine test from an Americo-approved lab. Miss the deadline or fail the test, and Americo cuts your death benefit starting in year four, by up to 30% in some cases, while your premium stays the same. Keeping your original death benefit means calling Americo before the deadline and paying a premium up to 30% higher.',
  },

  // Review rollout (October 2026): the remaining company-review pages, with
  // the same breadcrumb convention as the pilot. Held for content review:
  // Aflac, T2, both Colonial Penn pages and Trinity.
  '/5-reasons-you-should-be-worried-about-aarp-life-insurance/': {
    family: 'review', crumb: 'AARP',
    quickAnswer:
      'AARP life insurance is underwritten by New York Life, not AARP, and only AARP members can buy it. AARP term life premiums go up every 5 years, and term coverage ends at age 80. Passing AARP\'s health questions takes great health. If your health isn’t strong, you may only qualify for guaranteed issue, which costs more and has a 2-year waiting period before the full death benefit pays out.',
  },
  '/aarp-burial-insurance-review/': {
    family: 'review', crumb: 'AARP',
    quickAnswer:
      'AARP burial insurance is a New York Life group policy sold under the AARP name, and only AARP members can buy it. AARP term life premiums jump every five years, and term coverage ends at age 80. If you don’t pass AARP\'s health questions, you’re pushed toward the Guaranteed Acceptance plan, which costs more and pays only your premiums plus 10% interest if you die of natural causes in the first 2 years.',
  },
  '/aarp-life-insurance-review/': {
    family: 'review', crumb: 'AARP',
    quickAnswer:
      'For most buyers, AARP life insurance, issued by New York Life, delivers less coverage at a higher price than first-day coverage from other carriers. AARP Level Benefit Term Life premiums rise every 5 years, and the coverage ends at age 80. AARP Permanent Life can pay the full benefit from day one, but it costs more per dollar of coverage. Guaranteed Acceptance has a mandatory two-year waiting period: if death occurs during that time, the policy refunds only the premiums paid plus a small amount of interest.',
  },
  '/aflac-burial-insurance-review/': {
    family: 'review', crumb: 'Aflac',
    // The article's own opening paragraph (V17).
    quickAnswer:
      'Aflac burial insurance is whole life coverage for funeral and final expenses, typically from $2,000 to $50,000. If you qualify for the Aflac Level Plan, you get full coverage from day one at competitive rates; if you don’t qualify for that top tier, you’re offered the Modified Plan with its delayed benefits. Among burial insurance options, Aflac sits in the middle: solid, but not the cheapest or most flexible choice.',
  },
  '/baltimore-life-burial-insurance-review/': { family: 'review', crumb: 'Baltimore Life' },
  '/big-lou-term-life-insurance-review/': {
    family: 'review', crumb: 'Big Lou',
    quickAnswer:
      'Big Lou isn’t an insurance company. Lou is a marketing character for TermProvider Life Insurance, a licensed brokerage that sells term life policies from other insurers. Big Lou isn’t a scam, but every policy goes through health underwriting that can take weeks, and the coverage expires when the term ends. Big Lou can make sense for healthy people under about 55 who only want temporary coverage, though most seniors are better served elsewhere.',
  },
  '/burial-insurance/american-amicable-life-insurance-review/': {
    family: 'review', crumb: 'American Amicable',
    quickAnswer:
      'American Amicable is a legitimate insurer founded in 1910 and rated A (Excellent) by AM Best. It sells no-exam final expense whole life insurance (Senior Choice and Platinum Solution) and no-exam term life insurance (Term Made Simple and Easy Term). In my experience, its final expense coverage is expensive, and its underwriting is stricter than many carriers I work with. If your health answers place you in a Graded or Return of Premium plan, your family gets a reduced payout or only a refund of premiums for at least the first two years.',
  },
  '/cica-life-burial-insurance-review/': {
    family: 'review',
    crumb: 'CICA Life',
    quickAnswer:
      'CICA Life is a strong choice for seniors with serious health issues: its Superior Choice Standard plan gives first-day coverage for many conditions most other companies decline, as long as you meet its underwriting questions. AM Best rates CICA Life B++ (Good), lower than some top competitors. Its first-day rates run slightly higher than some other companies, so healthier applicants may find lower prices elsewhere. Its Superior Choice Guaranteed Issue plan has a two-year waiting period and usually costs more than other companies’ guaranteed issue plans.',
  },
  '/ethos-life-insurance-review/': {
    family: 'review', crumb: 'Ethos',
    quickAnswer:
      'Ethos isn’t an insurance company: it’s a licensed online agency selling term and whole life policies issued by partner insurers such as Legal & General America, Ameritas Life and TruStage. Ethos is built for speed, often with no medical exam, and works best for healthy young to middle-aged adults who want fast temporary coverage and don’t mind not getting the best pricing. Seniors and applicants with pre-existing conditions may be automatically placed in graded or small guaranteed issue plans.',
  },
  '/family-benefit-life-burial-insurance-review/': {
    family: 'review', crumb: 'Family Benefit Life',
    quickAnswer:
      'Family Benefit Life is an excellent choice for most people, mainly because its Golden Eagle first-day coverage plan is known for low rates and easy approval. Its underwriting is flexible, and most health issues qualify for first-day coverage, including diabetes if you started insulin after age 40 and haven’t had insulin shock, diabetic coma or a diabetic amputation. Family Benefit Life isn’t licensed in every state, but where it isn’t available, its sister company, Trinity Life Insurance Company, offers identical coverage.',
  },
  '/fidelity-life-burial-insurance-review/': {
    family: 'review', crumb: 'Fidelity Life',
    quickAnswer:
      'Fidelity Life’s RapiDecision Final Expense plan offers first-day coverage with no medical exam, but only if you’re healthy or have minor health issues like high blood pressure or high cholesterol, and it tends to cost more than other companies. Answer yes to any health question and you may be offered its RapiDecision Guaranteed Issue plan instead, which has a three-year waiting period rather than the two years most guaranteed issue plans carry. During that wait, a death from illness pays back only your premiums plus 5% interest.',
  },
  '/foresters-burial-insurance-review/': {
    family: 'review', crumb: 'Foresters',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'Foresters burial insurance is PlanRight whole life insurance, built to cover final expenses. There’s no medical exam; you answer a set of health questions. Your health determines whether you qualify for the level, graded or modified death benefit, and the level plan has first-day coverage. PlanRight is a decent option in certain situations, but rarely the best value if you actually shop around.',
  },
  '/gerber-life-insurance-review/': {
    family: 'review', crumb: 'Gerber Life',
    quickAnswer:
      'Gerber Life’s Guaranteed Issue whole life policy accepts applicants ages 50 to 80 with no health questions and no medical exam, but it carries a mandatory two-year waiting period, even if you’re healthy. If you die of a health or medical cause in the first two years, your beneficiary gets back only your premiums plus 10% interest; accidental death pays the full benefit from day one. Gerber’s premiums are significantly higher than those of most other carriers, so the plan only makes sense if your health is terrible and you have no other options.',
  },
  '/great-western-burial-insurance-review/': {
    family: 'review',
    crumb: 'Great Western',
    quickAnswer:
      'Great Western no longer sells new burial insurance. According to a notice from its parent company, Wellabe, Great Western stopped offering new final expense policies effective August 31, 2024; existing policies remain in force, and claims are still paid. When its plans were sold, healthy applicants could often find lower first-day rates elsewhere, and many applicants ended up in Great Western’s graded or two-year waiting period plans. If you’re shopping now, compare carriers that offer first-day coverage, or a guaranteed issue plan such as Gerber Life’s if your health rules out first-day coverage.',
  },
  '/guarantee-trust-life-insurance-review/': {
    family: 'review', crumb: 'Guarantee Trust Life',
    quickAnswer:
      'Guarantee Trust Life’s Heritage Plan is graded benefit whole life insurance for people ages 50 to 90 with significant health problems who don’t want a two-year waiting period plan. There’s no medical exam, just limited health questions. If you die in the first 12 months, the Heritage Plan pays your premiums plus 5%; in months 13 to 24, it pays 50%; after 24 months, it pays 100%. Accidental death is covered in full from day one. If you can qualify for first-day coverage, that’s the better choice.',
  },
  '/liberty-bankers-burial-insurance-review/': {
    family: 'review', crumb: 'Liberty Bankers',
    quickAnswer:
      'Liberty Bankers Life sells whole life burial insurance with no medical exam, but you still have to answer health questions. Its SIMPL Preferred and SIMPL Standard plans have no waiting period, and SIMPL Standard gives first-day coverage for some serious illnesses like COPD, kidney disease, and Parkinson’s disease. If you don’t qualify for either, its Modified Whole Life plan is expensive and has a three-year waiting period. A guaranteed issue plan with a two-year waiting period is a better option than that plan.',
  },
  '/open-care-life-insurance-review/': {
    family: 'review', crumb: 'Open Care',
    quickAnswer:
      'Open Care is a marketing company, not an insurer: responding to its ads connects you with a call center representative, and other carriers underwrite the policies and pay the claims. Open Care markets mostly guaranteed acceptance products, which cost more than first-day coverage for people who qualify for it, and most of its policies have a 2-year waiting period during which a death from natural causes returns only the premiums paid plus an additional amount that varies by product. Many seniors with controlled conditions still qualify for first-day coverage at lower rates.',
  },
  '/phoenix-life-burial-insurance-review-pros-cons/': {
    family: 'review', crumb: 'Phoenix Life',
    quickAnswer:
      'Phoenix Life burial insurance, now part of Nassau Re, is a no-exam whole life plan, Phoenix Remembrance Life, that can offer first-day coverage if you qualify. The catch is price: it’s often more expensive than other companies offering similar or better coverage, and its financial ratings sit below many top insurers. It can make sense for certain health conditions, like some mental disorders, but most people will find stronger and cheaper options elsewhere.',
  },
  '/primerica-life-insurance-review/': {
    family: 'review', crumb: 'Primerica',
    quickAnswer:
      'Primerica is a legitimate, financially stable life insurance company, but it sells only term life insurance, so your coverage is temporary and expires after a set period. Primerica policies require full medical underwriting, and when the term ends, renewal premiums can rise sharply, which is why many Primerica policies lapse at renewal. Term coverage can play a limited role for younger buyers with short-term income needs, but Primerica isn’t built for final expense planning or lifetime protection.',
  },
  '/prosperity-life-burial-insurance-review-pros-cons/': {
    family: 'review', crumb: 'Prosperity Life',
    quickAnswer:
      'Prosperity Life burial insurance is no-exam whole life coverage for final expenses, usually with face amounts between $1,500 and $35,000. Qualify for the Level Benefit plan and you get full coverage from the first day, and many medical conditions qualify. With worse health, you may be placed in the Graded Benefit plan, which pays only part of the death benefit in the first two years, or the Modified Benefit plan, which has a two-year waiting period and returns premiums instead. Prosperity Life may be your best option if you qualify for the Level Benefit plan, but not if you only qualify for the Graded or Modified plans.',
  },
  '/security-national-burial-insurance-review/': { family: 'review', crumb: 'Security National' },
  '/senior-life-insurance-review/': {
    family: 'review', crumb: 'Senior Life',
    quickAnswer:
      'Senior Life Insurance Company is a real, licensed insurer selling final expense whole life insurance with easy approval, even if you have health issues, and you can often qualify without a medical exam. The tradeoff is cost and limitations: Senior Life’s rates usually run higher than the market average, its coverage is usually smaller, and many of its plans include waiting periods before full benefits are paid. Reviews are mixed, and its captive agents sell only Senior Life products.',
  },
  '/state-farm/': {
    family: 'review', crumb: 'State Farm',
    quickAnswer:
      'State Farm burial insurance is a guaranteed issue whole life policy: no health questions, no medical exam and a mandatory two-year waiting period for every buyer. If you die of natural causes in the first two years, your family receives only the premiums paid plus 10% interest. Coverage tops out at $15,000 in most states, and premiums run higher because State Farm treats every applicant as high-risk. If your health is stable, a policy with simple health questions can often give you first-day coverage for a much lower monthly premium.',
  },
  '/transamerica-burial-insurance-review/': {
    family: 'review', crumb: 'Transamerica',
    quickAnswer:
      'Transamerica burial insurance can work, but only in the right situation. If you qualify for the Immediate Solution whole life policy, you get full coverage from day one with no waiting period. Transamerica’s underwriting is tougher, though, and many applicants get pushed into more expensive plans or the Easy Solution graded plan with its two-year waiting period, so you could pay more and still not have full protection right away.',
  },
  '/trinity-life-insurance-review/': {
    family: 'review', crumb: 'Trinity Life',
    // Built from the article's own facts (V21).
    quickAnswer:
      'Trinity Life’s burial insurance is the Golden Eagle whole life plan for ages 50 to 85, with $2,500 to $25,000 of coverage. Answer “no” to its health questions and you get full coverage from day one with no medical exam: just health questions, a prescription check and a short phone interview. Premiums never increase, the death benefit never decreases and the accelerated living benefit is included at no extra cost. Trinity Life isn’t licensed in every state, but its sister company, Family Benefit Life, offers identical coverage where Trinity Life isn’t available.',
  },
  '/united-heritage-burial-insurance-review/': {
    family: 'review',
    crumb: 'United Heritage',
    quickAnswer:
      'United Heritage offers two final expense plans. If you answer no to every health question, Protector whole life gives you full coverage from day one, but it tends to cost more than similar policies from other companies. If you qualify only for the Protector modified plan, a non-accidental death in the first two years pays back your premiums plus interest instead of the full death benefit. A.M. Best rates United Heritage A- (Excellent).',
  },
  '/valife/': {
    family: 'review', crumb: 'VALife',
    quickAnswer:
      'VALife is a legitimate whole life insurance program the VA runs for veterans with a service-connected disability rating from 0% to 100%, offering up to $40,000 in coverage with no medical exam or health questions. The catch is a mandatory two-year waiting period: if you die of natural causes in the first 24 months, your family gets back only the premiums you paid plus a small amount of interest. Healthy veterans can often pay less, and get first-day coverage, with a private plan that asks health questions.',
  },
  '/globe-life-price-increase/': {
    family: 'review', crumb: 'Globe Life',
    quickAnswer:
      'Yes, on its term life insurance. Globe Life’s term policy isn’t level term: it renews every five years, and your premium rises automatically at each renewal as you move into a higher age bracket, even if your health never changes. Depending on your state, Globe Life term coverage ends at age 80 or 90, with no payout and no refund if you outlive it. Globe Life’s whole life plans have level premiums, with face amounts up to $50,000.',
  },
  '/trustage-price-increase/': {
    family: 'review',
    crumb: 'TruStage',
    quickAnswer:
      'TruStage term life insurance goes up in price because the increases are built into the policy. The premium is set by five-year age bands and rises each time you enter a new band, through age 75, until the coverage ends at age 80. TruStage Term Life can look inexpensive at first but become much more expensive as you age. These increases apply to the term policy, not to TruStage’s whole life plans, whose premiums are fixed for life.',
  },
  '/senior-legacy-vs-senior-legacy-life/': { family: 'review', crumb: 'Senior Legacy' },

  // Core final-expense articles (October 2026): general education, buying
  // for family, seniors and Medicaid. Section Burial Insurance; the page's H1
  // is its breadcrumb unless the H1 is too long (then `crumb`).
  '/5-ways-to-get-burial-insurance-with-first-day-coverage/': {
    section: 'burialInsurance', crumb: '5 Ways to Get First-Day Coverage',
    quickAnswer:
      'To get burial insurance with first-day coverage, apply for a policy that asks basic health questions: answering them can often get you immediate coverage at a lower cost. Avoid burial insurance sold through the mail, which never asks health questions and comes with a two-year waiting period, and most companies advertising on TV, which typically offer insurance with a two-year waiting period. Every insurance company has different underwriting rules, so the key is knowing which one will accept your health issues, and an independent agency can help you find it.',
  },
  '/burial-insurance-calculator/': {
    crumb: 'Burial Insurance Calculator',
    section: 'burialInsurance',
    quickAnswer:
      'To calculate how much burial insurance you need, total the funeral you want: burial or cremation, the casket, a viewing, the headstone and transportation. Then add other end-of-life costs such as remaining medical bills, living expenses, legal costs, credit card bills and past-due accounts. Because of inflation, it’s wise to plan on at least $10,000 to $15,000 for funeral expenses.',
  },
  '/burial-insurance/and-coronavirus/': {
    section: 'burialInsurance',
    crumb: 'Burial Insurance and Coronavirus',
    quickAnswer:
      'Burial insurance pays a COVID-19 death like any other natural death, subject to the policy’s terms and any waiting period. While you’re hospitalized with COVID-19, ordinary first-day underwriting has to wait, and a guaranteed issue policy with a two-year waiting period may be your only option. Once you’ve been discharged, have recovered and your doctor has cleared you, a past COVID-19 infection generally has no underwriting impact on its own. Many insurers still ask about recent hospital stays, so how recently you were hospitalized and your other health conditions matter.',
  },
  '/burial-insurance/and-suicide/': {
    section: 'burialInsurance',
    quickAnswer:
      'Burial insurance covers death by suicide, but only after the policy’s suicide exclusion period ends. The standard exclusion runs two years from the date the policy is issued, although a few states require a shorter period, such as one year. If death by suicide happens during the exclusion period, the death benefit isn’t paid, and the policy sets any refund of premiums. Once the exclusion ends, suicide is covered under the policy terms, but it isn’t an accidental death, so accidental death benefits don’t apply.',
  },
  '/burial-insurance/borrowing-against-cash-value/': {
    crumb: 'Borrowing Against Cash Value',
    section: 'burialInsurance',
    quickAnswer:
      'Borrowing against cash value trades fast access for real risk. Whole life, universal life, and IUL policies let you borrow once they build enough cash value. A policy loan is quick and flexible: there’s no credit check, and you can spend the money on anything. The trade-off is that the loan reduces your death benefit, adds interest, and can make the policy lapse if it grows too large, and a lapse could leave you owing taxes on the money you took out.',
  },
  '/burial-insurance/build-chart/': {
    section: 'burialInsurance', crumb: 'Height & Weight Build Charts',
    quickAnswer:
      'A life insurance build chart is the height-and-weight guideline insurance companies use to set your risk level and pricing. Your build places you in a risk class, such as Preferred, Standard, or table-rated, that directly controls your premium, and falling over or under a company’s limits can mean higher rates or a decline. Every company uses its own chart, so one might approve you at a good rate while another charges more or declines you completely. Burial insurance and simplified-issue whole life policies are usually more lenient than term life.',
  },
  '/burial-insurance/burial-insurance-application-process/': {
    crumb: 'Application Process',
    section: 'burialInsurance',
    quickAnswer:
      'The burial insurance application process is straightforward. You get a free quote, choose a simplified issue or guaranteed issue policy, and fill out the application with your basic personal and health information. Most people then complete a short phone interview with the insurance company and wait for underwriting to approve the policy. Some plans offer same-day approval with no medical exam, while others add a waiting period if your health is higher risk. Applying with the right insurance company from the start keeps you from getting stuck with worse coverage.',
  },
  '/burial-insurance/burial-insurance-near-me/': {
    crumb: 'Burial Insurance Near Me',
    section: 'burialInsurance',
    quickAnswer:
      'Affordable burial insurance near you depends on how you apply and which insurance company you apply with, not on your location. Every company underwrites health differently, so the wrong match can cost you more or limit your coverage. Most people can qualify without a medical exam, and if you answer “no” to all the health questions, you qualify for a level death benefit plan with no waiting period. Cheaper plans often come with trade-offs like waiting periods or lower payouts.',
  },
  '/burial-insurance/cheap/': {
    section: 'burialInsurance',
    quickAnswer:
      'Cheap burial insurance exists, but you have to understand what “cheap” really means. The lowest rates require answering health questions and qualifying for a better rate class. Skip the health questions and you’ll pay more and wait two years before full benefits take effect. Policies sold through TV and magazine ads are always more expensive than shopping through a final expense specialist; depending on your age and health, you may overpay by 35% to 100% buying that way.',
  },
  '/burial-insurance/contestability-period/': {
    crumb: 'Contestability Period',
    section: 'burialInsurance',
    quickAnswer:
      'The burial insurance contestability period is usually the first two years after your policy starts. During those two years, the insurance company can review your application and investigate a death claim to check whether you answered honestly about your health and lifestyle. If it finds missing or incorrect information, it can delay, reduce or deny the payout. After two years, the policy becomes much harder to challenge, and claims are usually paid without issue unless there’s clear fraud.',
  },
  '/burial-insurance/dui-dwi/': {
    crumb: 'DUI or DWI',
    section: 'burialInsurance',
    quickAnswer:
      'You can get burial insurance with a DUI or DWI. Some companies don’t ask about DUIs, and older offenses are often treated differently from recent ones. With companies that ask, a recent DUI can lead to a decline, especially when it’s tied to alcohol or drug treatment or other medical history, which can limit you to guaranteed issue. Answer every application question truthfully, but you don’t have to volunteer a DUI the application doesn’t ask about.',
  },
  '/burial-insurance/felony-conviction/': {
    crumb: 'Felony Conviction',
    section: 'burialInsurance',
    quickAnswer:
      'Yes. Burial insurance with a felony conviction is more available than most people think: few insurance companies ask about felony convictions, and some don’t ask at all. If you’re generally healthy, you can easily qualify for a level death benefit plan with first-day coverage. Timing and severity still matter: if your conviction is recent or violent, or you’re still on probation, many companies will decline you or delay approval.',
  },
  '/burial-insurance/final-expense-life-insurance-dave-ramsey/': {
    crumb: 'Dave Ramsey Advice',
    section: 'burialInsurance',
    quickAnswer:
      'Dave Ramsey recommends term life insurance and tells people to “buy term and invest the difference” instead of buying whole life insurance, which he criticizes as a poor investment. That advice can work for younger people who need to replace their income for a set number of years. Applied broadly to seniors who need coverage for funeral costs and final bills, it falls short: term life expires, and new coverage at older ages can be expensive or impossible to get. Final expense whole life insurance is permanent coverage with premiums that never increase, so the death benefit is still there when your family needs it.',
  },
  '/burial-insurance/how-to-apply-for-burial-insurance/': {
    crumb: 'How to Apply',
    section: 'burialInsurance',
    quickAnswer:
      'Applying for burial insurance is straightforward. You choose the type and amount of coverage, compare quotes from several insurance companies, and complete an application with an agent by phone or in person, including questions about your medical history. Some applications are approved the same day, while others need a quick phone interview or review. Applying with the right company for your health determines whether you get full first-day coverage or a waiting period.',
  },
  '/burial-insurance/is-burial-insurance-permanent/': {
    crumb: 'Is Burial Insurance Permanent?',
    section: 'burialInsurance',
    quickAnswer:
      'Yes, burial insurance is permanent coverage, not temporary. It’s a type of whole life insurance that stays in force for your entire life as long as you keep paying the premium. Your premiums stay the same, and the death benefit does not decrease. That’s the key difference from term life insurance, which lasts only 10 to 30 years and then expires.',
  },
  '/burial-insurance/life-insurance-no-exam/': {
    section: 'burialInsurance',
    quickAnswer:
      'Yes. No exam final expense life insurance is whole life coverage that skips bloodwork and doctor visits, but you still answer health questions and the insurer checks your prescription records. Most no-exam plans offer full first-day coverage as long as you can pass the basic health questions. If you can’t, guaranteed acceptance plans skip the questions but always carry a 2-year waiting period for natural causes.',
  },
  '/burial-insurance/life-insurance-with-no-waiting-period/': {
    section: 'burialInsurance',
    crumb: 'Life Insurance With No Waiting Period',
    quickAnswer:
      'Yes. Life insurance with no waiting period, called first-day or level benefit coverage, pays the full death benefit from the day the policy takes effect, not a refund of premiums. It’s simplified issue whole life (final expense or burial insurance) from insurance companies such as Mutual of Omaha and Aetna, and you qualify by answering health questions, with no medical exam. Guaranteed acceptance plans skip the health questions but always carry a 2-year waiting period for natural-cause deaths.',
  },
  '/burial-insurance/no-questions-asked/': {
    section: 'burialInsurance',
    quickAnswer:
      'No questions asked burial insurance is guaranteed acceptance whole life insurance: no medical exam, no health questions, and guaranteed approval regardless of your medical conditions. The catch is the two-year waiting period for natural death. A natural death during those two years pays your family your premiums back plus an additional amount set by the contract, typically 7% to 10%. If you qualify, burial insurance with a few health questions is better, because it gives you immediate first-day coverage at a lower premium.',
  },
  '/burial-insurance/online/': {
    section: 'burialInsurance',
    quickAnswer:
      'Yes, you can buy burial insurance online, and it’s quick and convenient. The catch is that online forms don’t always match you with the right insurance company for your health, so you could be approved at higher rates or with a waiting period you didn’t expect. Simplified issue plans ask a few yes-or-no health questions and cover you from day one if you qualify. Guaranteed issue plans skip the health questions but come with a two-year waiting period.',
  },
  '/burial-insurance/scams/': {
    crumb: 'Burial Insurance Scams',
    section: 'burialInsurance',
    quickAnswer:
      'Burial insurance scams usually come down to confusion and missing details. Watch for term life insurance sold as burial insurance, which typically goes up in price every five years and may expire once you pass 80, and no-questions-asked policies that don’t cover natural causes of death from day one. Other scams include teaser rates, fake websites and agents, identity theft emails and calls, and agents who pocket your premiums. Never pay premiums in cash, and confirm the insurance company receives your payments.',
  },
  // Rewritten T2/T-2 mailer guide (October 2026; Randy's sourced research).
  '/t2-life-insurance/': {
    section: 'burialInsurance', crumb: 'T2 Life Insurance Form',
    quickAnswer:
      'The T2 (or T-2) form is a final expense mailer, not an insurance company or an insurance policy. Regulators have tied mailers like it to lead generation: if you send the card back, your information can go to an insurance agent or agency who contacts you to sell coverage. The mailer doesn’t decide which insurance company you’re offered, your price, your approval or any waiting period. The actual insurance company and policy decide those.',
    related: [
      { href: '/burial-insurance/state-regulated-life-insurance/' },
      { href: '/burial-insurance/scams/' },
    ],
  },
  '/burial-insurance/with-first-day-coverage/': {
    crumb: 'First-Day Coverage',
    section: 'burialInsurance',
    quickAnswer:
      'Burial insurance with first-day coverage pays your full death benefit from day one, whether you die from an accident or a medical cause. To qualify, you answer basic health questions so the insurance company can judge your risk, with no medical exam. Most people qualify, even when they’re not in perfect health. Skip the health questions and you’re placed in a guaranteed issue plan with a 2-year waiting period, where a natural death early on returns only your premiums plus interest to your family.',
  },
  '/declined-for-life-insurance/': {
    crumb: 'Declined for Life Insurance',
    section: 'burialInsurance',
    quickAnswer:
      'A decline from one life insurance company doesn’t mean every company will turn you down, because each insurer underwrites risk differently. Start by finding out exactly why you were declined, and correct any errors in your medical records. Life insurance companies share coded information from past applications through the Medical Information Bureau (MIB), so answer every application question truthfully. An independent agent can compare companies for your condition, and guaranteed issue coverage, with a two-year waiting period, remains an option.',
  },
  '/finding-affordable-burial-insurance/': {
    crumb: 'Affordable Burial Insurance',
    section: 'burialInsurance',
    quickAnswer:
      'To find affordable burial insurance, shop around and compare prices from several insurance companies before you apply. The cheapest policies typically ask health questions, because lower risk means a lower premium. Guaranteed acceptance plans skip the health questions but cost more and carry a two-year waiting period for natural death. Your price depends on your age, gender, height and weight, tobacco use, health and coverage amount, and the younger you are, the cheaper it is.',
  },
  '/how-much-burial-insurance-do-i-need/': {
    crumb: 'How Much Coverage Do I Need?',
    section: 'burialInsurance',
    quickAnswer:
      'It depends on what you want covered. Add up the funeral and burial or cremation you want, then add medical bills, debts and other final expenses. The average funeral and burial costs around $10,000, so it’s wise to plan on at least $15,000 to cover inflation. Most burial insurance policies fall between $5,000 and $25,000, and you’ll need more to also pay bills or leave extra money behind.',
  },
  '/is-burial-insurance-worth-it/': {
    crumb: 'Is Burial Insurance Worth It?',
    section: 'burialInsurance',
    quickAnswer:
      'For many families, yes. Burial insurance is a whole life policy that keeps funeral and final expenses from becoming a burden on the people you leave behind, and its premiums stay the same for life. Most applicants can qualify for first-day coverage by answering health questions, while guaranteed acceptance plans accept anyone but have a two-year waiting period for natural death, so avoid a plan with a longer waiting period when a better option is available. It makes the most sense when your savings or existing life insurance wouldn’t cover your final expenses.',
  },
  '/the-importance-of-burial-insurance/': {
    crumb: 'Importance of Burial Insurance',
    section: 'burialInsurance',
    quickAnswer:
      'Burial insurance is whole life insurance built to pay for funeral costs, medical bills and other final expenses, so your family isn’t left scrambling for money when you die. The death benefit is smaller, usually $5,000 to $25,000, and goes directly to your beneficiary, who can spend it however they choose. Premiums are fixed, the death benefit never decreases and the policy lasts your lifetime.',
  },
  '/life-insurance-height-weight-guidelines/': {
    crumb: 'Height and Weight Guidelines',
    section: 'burialInsurance',
    quickAnswer:
      'Life insurance companies use height and weight “build charts” to rate your risk and set what you’ll pay. If your height and weight fall within a company’s optimum range, you can potentially get lower rates. If you’re above or below it, you may still qualify, possibly at a higher price, and if you’re well over or under, you may be denied by some companies but not others. Every insurer has its own build chart, and final expense policies often have less strict build charts or may not have them at all.',
  },
  '/funeral-plan-insurance-policies/': {
    crumb: 'Funeral Plan Insurance',
    section: 'burialInsurance',
    quickAnswer:
      'Funeral plan insurance is a small whole life insurance policy that pays cash to your beneficiary when you die, to cover your funeral, medical bills and other final expenses. It differs from a prepaid funeral contract, where you pay a funeral home in advance for specific goods and services. If you qualify by answering health questions, you can get first-day coverage with no waiting period. Guaranteed acceptance plans make you wait two years before the full natural-death benefit pays, while some graded plans for people with health issues limit the benefit for three years, so if you need guaranteed acceptance, choose a two-year plan instead of accepting a longer waiting period when a better option is available.',
  },
  '/rapture-life-insurance/': {
    section: 'burialInsurance',
    crumb: 'Rapture Life Insurance',
    quickAnswer:
      'No life insurance policy pays automatically because of a Rapture-style disappearance, but the claim isn’t automatically denied either. A policy pays when death is legally established, and a disappearance alone isn’t proof of death. Under state law, a court can eventually declare a missing person legally dead, and that declaration, together with the insurer’s claim paperwork, may let the beneficiary file a claim under the policy. How long that takes depends on the state and the circumstances.',
  },
  '/burial-insurance/brother/': {
    crumb: 'Burial Insurance for Brother',
    section: 'burialInsurance',
    quickAnswer:
      'Yes, you can own and pay for a burial insurance policy on your brother, subject to the insurance company’s insurable-interest, consent, and policy rules. Your brother must know about the policy, agree to it, and complete whatever signature or authorization process the insurer requires. If he’s healthy, a simplified issue plan with first-day coverage may be available. If his health is poor, graded, modified, or guaranteed acceptance plans may be options, and guaranteed acceptance has a two-year waiting period for the full natural-death benefit.',
  },
  '/burial-insurance/sister/': {
    section: 'burialInsurance',
    quickAnswer:
      'Yes, you can buy burial insurance on your sister, but you must show “insurable interest,” meaning her death would cause you a financial loss, such as shared bills, caregiving costs, or debt responsibility. She also has to know about the policy and agree to it, and she must complete whatever signature or authorization process the insurance company requires, even for no-exam policies. Skip these steps or set the policy up wrong, and it can be denied or canceled.',
  },
  '/burial-insurance/parents/': {
    crumb: 'Parents',
    section: 'burialInsurance',
    quickAnswer:
      'Yes, you can buy burial insurance on your parents. As their child, you have an insurable interest, but your parents must consent and sign the application. No medical exam is required; they answer health questions, and the carrier checks their prescription history. Most applicants qualify for first-day coverage even with health issues, while a parent with a significant medical condition may only qualify for guaranteed issue, which has a two-year waiting period.',
  },
  '/burial-insurance/can-i-buy-life-insurance-on-my-mother/': {
    section: 'burialInsurance',
    quickAnswer:
      'Yes, you can buy life insurance on your mother, within two rules. She must consent and sign the application, because buying a policy without her knowledge is illegal. And you need insurable interest: her death would cost you money, such as funeral expenses or medical bills. If her health is poor, a guaranteed acceptance policy still accepts her, but with a two-year waiting period and a limited death benefit.',
  },
  '/burial-insurance/on-someone-else/': {
    section: 'burialInsurance',
    quickAnswer:
      'Yes, you can buy burial insurance on someone else, but you need two things: consent and insurable interest. The person has to agree to the policy and sign the application, and you must show their death would affect you financially. Children commonly buy burial insurance for parents, and spouses for each other. You can’t secretly take out a policy on someone or insure a friend. Coverage on a minor child follows different rules, set by the insurance company and state law.',
  },
  '/burial-insurance/life-insurance-widows/': {
    section: 'burialInsurance',
    quickAnswer:
      'Final expense life insurance for widows is a whole life policy with a smaller benefit, usually enough for funeral bills, medical expenses and small debts. Premiums stay level, and the benefit never decreases. Most widows can qualify for first-day coverage through simplified issue plans, even if they take medication or manage chronic conditions. Guaranteed issue plans skip health questions but cost more and carry a two-year waiting period.',
  },
  '/what-happens-when-your-spouse-died-no-life-insurance/': {
    section: 'burialInsurance', crumb: 'When a Spouse Dies Without Life Insurance',
    quickAnswer:
      'When your spouse dies without life insurance, no death benefit comes in, so the funeral, medical bills and debts are paid from savings, the estate or the family’s own pockets. If that isn’t enough, families take out loans, use credit cards or sell assets just to get through it. Some help exists, such as Social Security’s one-time $255 death benefit, VA burial benefits for veterans’ families and local indigent burial programs, but government help is small and won’t cover a full funeral.',
  },
  '/burial-insurance/for-seniors/': {
    crumb: 'Burial Policies for Seniors',
    section: 'burialInsurance',
    quickAnswer:
      'Burial policies for seniors are small whole life insurance plans designed to pay funeral costs. Seniors choose them because approval is easier and coverage lasts for life. A simplified issue plan asks a few health questions and gives you first-day coverage. A guaranteed acceptance plan asks no health questions, but it has a two-year waiting period before your beneficiary receives the full death benefit for a natural death.',
  },
  '/burial-insurance/funeral-insurance-for-seniors/': {
    crumb: 'Funeral Insurance for Seniors',
    section: 'burialInsurance',
    quickAnswer:
      'Funeral insurance for seniors is whole life insurance built to pay final expenses such as the funeral, medical bills and small debts, usually sold to people ages 50 to 85. Simplified issue plans ask basic health questions, and most health conditions will be approved with no waiting period. Guaranteed acceptance plans ask no health questions, but they carry a two-year waiting period before the full death benefit pays for a natural death.',
  },
  '/burial-insurance/guaranteed-issue-life-insurance-for-seniors/': {
    crumb: 'Guaranteed Issue Life Insurance',
    section: 'burialInsurance',
    quickAnswer:
      'Guaranteed acceptance life insurance, also called guaranteed issue, is a small whole life policy that accepts you with no health questions and no medical exam. On the guaranteed acceptance plans we recommend, the full natural-death benefit has a two-year waiting period: if you die of natural causes in that time, your family receives the premiums you paid plus an extra amount set by the contract, typically 7% to 10%, while a covered accidental death can pay the full benefit from day one. Because these plans cost more, check first whether you qualify for first-day coverage.',
  },
  '/burial-insurance/life-insurance-for-seniors/': {
    section: 'burialInsurance', crumb: 'Life Insurance for Seniors',
    quickAnswer:
      'Seniors ages 50 to 85 can buy term life, whole life or burial insurance. Term life costs the least but can expire before you pass away, while whole life and burial insurance cover your entire life. You don’t need a medical exam, and most seniors qualify for a first-day coverage plan even with health issues. Serious conditions often push you into a guaranteed issue plan with a 2-year waiting period.',
  },
  '/burial-insurance/over-70/': {
    crumb: 'Burial Insurance Over 70',
    section: 'burialInsurance',
    quickAnswer:
      'Yes, you can still get burial insurance over 70, but your options depend heavily on your health and timing, and you can get approved even with health problems. A whole life burial policy keeps the same monthly premium as you age and won’t expire as long as you keep paying, while some TV and magazine policies may increase in price every five years. If you qualify for a plan with first-day coverage, it’s much better than a guaranteed acceptance policy, which costs more and comes with a 2-year delay. Most companies accept applicants 85 and younger.',
  },
  '/burial-insurance/over-80/': {
    crumb: 'Burial Insurance Over 80',
    section: 'burialInsurance',
    quickAnswer:
      'Yes, you can still get burial insurance over 80, though your options are limited and more expensive, and you can get approved even with health problems. A whole life burial policy keeps the same monthly premium as you age and won’t expire as long as you keep paying, while some TV and magazine policies may increase in price every five years. Timing matters most: very few companies will consider coverage for people over 85, so if you’re 80 to 85, now is the best time to buy.',
  },
  '/final-expense-life-insurance-over-80/': {
    crumb: 'Seniors Over 80',
    section: 'burialInsurance',
    quickAnswer:
      'Yes. Over 80, final expense insurance is usually your only real option: a small whole life policy for funeral and final expenses, with no medical exam. If your health fits an insurance company’s guidelines, simplified issue whole life can still give you first-day coverage. If not, guaranteed issue plans accept you without health questions but cost more and have a two-year waiting period for natural causes. Each company sets its own age cutoffs, so another company may still accept you after one says no.',
  },
  '/final-expense-life-insurance-medicaid/': {
    crumb: 'Final Expense and Medicaid',
    section: 'burialInsurance',
    // Quick Answer re-derived October 2026 after the Medicaid corrections (eCFR SSI and Medicaid rules).
    quickAnswer:
      'A final expense policy doesn’t automatically disqualify you from Medicaid. Whether Medicaid counts the policy depends on your state and Medicaid program, who owns it, its face value and its cash surrender value. Don’t change a policy’s owner just to protect your Medicaid eligibility without checking your state’s rules first, because changing ownership can count as a transfer of assets.',
  },
  '/medicaid-spend-down-rules-on-life-insurance/': {
    crumb: 'Medicaid Spend-Down Rules',
    section: 'burialInsurance',
    quickAnswer:
      'Yes, life insurance can count. Medicaid doesn’t count the death benefit, but the cash surrender value of whole life or other permanent insurance can count toward your state’s asset limit unless an exclusion applies, such as the $1,500 total face value rule many states use. Term life has no cash value, so it usually doesn’t count. Asset limits vary by state and Medicaid program, and giving away or transferring a policy can be treated as a transfer under the five-year look-back for long-term care Medicaid.',
  },

  // Remaining editorial articles (October 2026). Funeral, cremation and
  // end-of-life articles have no indexable hub, so they sit at Home › page;
  // flameless cremation is a burial-insurance article.
  '/burial-vs-cremation/': {
    section: 'none',
    quickAnswer:
      'Cremation usually costs much less than burial because it skips the casket, burial plot and cemetery fees. It also gives your family more time and memorial options, like a service held later or keeping or scattering the ashes. Burial costs more because the cemetery bills separately for the plot, vault, opening and closing, and marker, but it gives your family a permanent place to visit and fits many cultural and religious traditions.',
  },
  '/cremation-cost-and-info/': {
    crumb: 'Cremation Cost',
    section: 'none',
    quickAnswer:
      'Direct cremation, with no viewing or ceremony, usually costs about $1,000 to $3,000 depending on where you live and the provider. Services raise the price fast: the NFDA median for a cremation with a viewing and memorial service is about $6,280. The difference comes from viewings, ceremonies, urns and funeral home fees; the cremation itself is rarely the most expensive part.',
    related: [
      { href: '/cremation-cost-questions/' },
    ],
  },
  '/cremation-cost-questions/': {
    section: 'none', crumb: 'Cremation Questions',
    quickAnswer:
      'Cremation cost depends on the services you choose. Direct cremation, which skips the viewing and ceremony, is the cheapest option. Low advertised prices usually leave out required fees for death certificates, transportation and the basic container. Adding a viewing, chapel service or memorial can make cremation cost about as much as a simple burial package. To save, ask for an itemized price list, compare cremation providers and use an urn bought elsewhere.',
  },
  '/how-much-does-a-funeral-cost/': {
    crumb: 'Funeral Cost',
    section: 'none',
    quickAnswer:
      'A funeral can easily cost thousands of dollars. The median U.S. adult funeral with viewing and burial costs $7,848, or up to $9,420 when the cemetery requires a vault. A funeral with viewing and cremation costs $6,970, while a direct cremation can cost less than $1,000. Your total depends on your choices, and a cemetery plot, headstone, obituary and flowers aren’t included in those figures.',
    related: [
      { href: '/burial-vs-cremation/' },
      { href: '/cremation-cost-and-info/' },
    ],
  },
  '/pay-for-a-funeral-without-life-insurance/': {
    crumb: 'Paying for a Funeral',
    section: 'none',
    quickAnswer:
      'Without life insurance, the family typically pays the funeral bill, and most funeral homes require full payment upfront before services are scheduled. Most families scramble with savings, credit cards, retirement money, loans or online fundraisers, which drain savings or add high-interest debt. Simpler choices like direct cremation, green burial or a memorial service without the body present can lower costs significantly. Government help is limited, such as Social Security’s one-time $255 death benefit.',
  },
  '/prepaid-caskets-pros-and-cons/': {
    section: 'none',
    quickAnswer:
      'A prepaid casket is a funeral home merchandise contract: you choose a specific casket model, pay upfront, and the funeral home promises to provide that model at the time of death. It can curb emotional overspending and help someone who wants a very specific design, but most families don’t benefit from one. It ties your family to one funeral home and one set of rules, and portability, refunds and substitutions depend on state law and the funeral home’s policies. Final expense life insurance pays a cash benefit your family can use at any funeral home.',
  },
  '/prepaid-funeral/': {
    section: 'none',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'A prepaid funeral plan lets you pay a funeral home in advance for specific services, in a lump sum or in installments. The funeral home either puts your money in a state-regulated trust fund or buys a life insurance policy with the death benefit assigned to them. You lock in today’s prices and reduce stress for your family, but your money stays tied to that one funeral home.',
    related: [
      { href: '/prepaid-caskets-pros-and-cons/' },
    ],
  },
  '/what-to-do-when-a-loved-one-dies/': {
    crumb: 'After a Loved One Dies',
    section: 'none',
    quickAnswer:
      'Start by having the death legally pronounced by someone with authority, such as a doctor, hospice nurse, coroner or medical examiner, and order multiple copies of the death certificate. Next, call a funeral home, notify family and plan the burial or cremation. After that, handle the will, life insurance policies and financial accounts: start any life insurance claim and notify Social Security, the bank and the credit card companies.',
  },
  '/burial-insurance/donating-your-body-to-science/': {
    section: 'none', crumb: 'Donating Your Body to Science',
    quickAnswer:
      'To donate your body to science, pre-register with a medical school, university or whole body donation program before death and sign its consent form. Tell your family and put instructions in your will so they know whom to contact. Many programs cover transportation and cremation, but some don’t cover transportation, and a program may reject your donation. That’s why you still need a backup plan, such as burial insurance, for the final expenses your family can still face.',
  },
  '/flameless-cremation-burial-insurance/': {
    crumb: 'Flameless Cremation Insurance',
    section: 'burialInsurance',
    quickAnswer:
      'Yes. Burial insurance pays your beneficiary a cash death benefit that can generally be used for any lawful final expense, including flameless cremation (aquamation), so you don’t need a special policy, just enough coverage. Flameless cremation is legal in a growing number of states, but not all, so check your state and the providers near you. Aquamation usually costs less than a traditional burial, but its price can be comparable to or higher than flame cremation. If you buy a guaranteed issue policy, the full natural-death benefit is delayed for two years.',
  },
  // Occupation and member-organization pages: final-expense articles go under
  // Burial Insurance; employer group life is top level.
  '/burial-insurance/final-expense-insurance-for-pastors-and-congregations/': {
    section: 'burialInsurance', crumb: 'Pastors and Congregations',
    quickAnswer:
      'Final expense insurance for pastors and congregations is whole life insurance that pays funeral costs, medical bills and small debts after a death. Many small congregations don’t include personal life insurance in a pastor’s benefits, so when a pastor dies, many churches have to fundraise for final expenses. A final expense policy gives the family and the church immediate cash instead. It requires no medical exam, and every year you wait, the premium goes up.',
  },
  '/burial-insurance/native-americans/': {
    section: 'burialInsurance',
    quickAnswer:
      'Burial insurance for Native Americans works the same as it does for anyone else: no special policy exists based on Native American ancestry or tribal membership. Your eligibility depends on your age, health answers and state, and if your health qualifies, your best option is a level death benefit plan with first-day coverage. Separately, some tribes may provide burial assistance or burial funds for eligible members, but those benefits depend on the specific tribe and program and are not life insurance.',
  },
  '/burial-insurance/veterans/': {
    section: 'burialInsurance',
    quickAnswer:
      'Burial insurance for veterans fills the gap VA burial benefits leave. The VA helps with burial allowances, transportation, and gravesites in national cemeteries, but those payments are limited and often reimburse only part of the cost. Burial insurance pays your family cash directly so they can cover every final expense. No medical exam is required, and most veterans can answer the health questions and get approved for simplified issue coverage with no waiting period. Veterans with dementia, or who need another person’s help with bathing, dressing, eating, toileting or transferring, qualify only for guaranteed acceptance, which has a two-year waiting period for natural death, and dialysis usually means guaranteed acceptance as well.',
  },
  '/final-expense-life-insurance-retired-truckers/': {
    crumb: 'Retired Trucker Insurance',
    section: 'burialInsurance',
    quickAnswer:
      'Yes. Most retired truckers can get final expense whole life insurance, and many qualify for first-day coverage even with common conditions like controlled diabetes, high blood pressure, sleep apnea, mild COPD or past heart procedures. Your options depend on how well those conditions are controlled, recent hospitalizations or procedures, the insurance company and your state. Serious conditions such as continuous oxygen use, dialysis or a recent heart attack usually lead to a graded, modified or guaranteed acceptance plan, with only narrow exceptions, and current cancer means a guaranteed acceptance plan. Comparing companies helps you avoid a two-year waiting period you don’t need.',
  },
  '/american-legion-life-insurance/': {
    crumb: 'American Legion Life Insurance',
    section: 'burialInsurance',
    quickAnswer:
      'American Legion insurance isn’t full life insurance. The no-cost LegionCare benefit is accidental death coverage only: it pays up to $5,000 for a covered accident tied to a Legion event, $1,000 for other covered accidents and nothing for illness. The Auxiliary senior term plan, underwritten by Hartford Life and Accident Insurance Company, is guaranteed acceptance but caps coverage at $25,000 under age 65 and $10,000 at 65 or older; its premiums rise every five years, and coverage over $5,000 drops to $5,000 at age 80.',
  },
  '/elks-lodge-life-insurance-options/': {
    crumb: 'Elks Lodge Life Insurance', section: 'burialInsurance' },
  '/lions-club-member-life-insurance/': {
    section: 'burialInsurance', crumb: 'Lions Club Member Life Insurance',
    quickAnswer:
      'Lions Club membership includes no life insurance, death benefit or funeral benefit; Lions Clubs International carries only liability insurance for official club activities. To protect your family, you need your own personal policy. Term life offers higher coverage for families who still have a mortgage, dependents or other obligations, but many companies stop offering it after age 70 to 75. After that, whole life becomes the main option, and simplified issue plans pay full benefits immediately and are designed to approve common conditions such as high blood pressure and controlled diabetes.',
  },
  '/veterans-of-foreign-wars-vfw-life-insurance-options/': {
    section: 'burialInsurance',
    crumb: 'VFW Life Insurance Options',
    quickAnswer:
      'VFW membership includes no free life insurance that pays for a death from illness or natural causes. Members in good standing get a no-cost accidental death and dismemberment benefit of up to $1,000, which drops to 50% at age 75 and pays only for covered accidents. Term life, senior term life and extra accident coverage are sold separately through the VFW Insurance Program, and VFW term premiums can rise as you age. For permanent coverage, many veterans compare whole life plans from independent carriers.',
  },
  '/life-insurance-for-employees/': {
    crumb: 'Life Insurance for Employees',
    section: 'none',
    quickAnswer:
      'Group life insurance through your job can be a good starting point, but it usually isn’t enough. It’s often free or very cheap, and many employees get approved without a medical exam, but most plans cover only 1 to 2 times your salary, and you will usually lose the coverage when you leave your job. If group coverage falls short, you may need to add an individual life insurance policy, which you own and can keep even if you leave your job.',
  },
  // Term, mortgage protection and other products: top level for now.
  '/term-life-conversion-to-whole-life/': {
    crumb: 'Term Life Conversion',
    section: 'none',
    quickAnswer:
      'Yes. If your term policy has a conversion option, you can usually switch some or all of it to whole life before the deadline set in your contract, without new medical underwriting. The whole life premium is usually based on your age when you convert and, for the same coverage amount, is generally much higher than your term premium. Converting a smaller amount can keep the premium closer to what you pay now. Check your policy’s conversion deadline, because missing it ends the option.',
  },
  '/term-life-insurance-doctors/': {
    crumb: 'Term Life for Doctors',
    section: 'none',
    quickAnswer:
      'Doctors usually need far more life insurance than an employer group plan provides. Group plans often pay one or two times salary, while a common rule of thumb is 10 to 15 times income, and a typical range for physicians is $2,000,000 to $5,000,000, depending on specialty, debt, dependents and goals. Most doctors need longer-term level coverage, such as a 20- or 30-year term, in a personally owned policy that follows them through every job change.',
  },
  '/term-life-insurance-truckers/': {
    crumb: 'Truck Driver Term Life',
    section: 'none',
    quickAnswer:
      'Term life is usually the smartest starting point for truck drivers because it buys the most coverage for the lowest cost. Insurers treat trucking as higher risk and look closely at your health, driving history and job details, so your job can raise rates, but most drivers still qualify. Simplified issue term with no medical exam fits life on the road, and term lets you lock in coverage for 10, 20 or 30 years to protect your income, debts and family.',
  },
  '/term-life-insurance-guide-everyone/': {
    crumb: 'Term Life Insurance Guide',
    section: 'none',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'A term life insurance policy covers you for a set period, usually 10 to 30 years, and pays your beneficiary if you die during that term. You pay a set premium, and as long as you pay on time, the insurance company cannot change the price during the guaranteed term. Term life builds no cash value. It is usually the right tool when your largest financial risks are temporary.',
    related: [
      { href: '/term-life-insurance-doctors/' },
    ],
  },
  '/mortgage-protection-life-insurance/': {
    section: 'none',
    // Wording supplied by Randy (October 2026).
    quickAnswer:
      'Mortgage protection life insurance is life insurance purchased to help your family pay the mortgage if you die. For many homeowners, term life insurance is the most practical option because it can provide a larger death benefit during the years the mortgage is being paid.',
  },
  '/cancer-insurance/': {
    section: 'none',
    quickAnswer:
      'Cancer insurance is optional supplemental health coverage that pays you money after a diagnosis of a covered cancer. Depending on the policy, it pays a lump sum or set benefits during treatment, and you can spend it on deductibles, travel, lost income and other costs your health insurance doesn’t fully cover. It doesn’t replace health insurance, and many policies have waiting periods and benefit limits. Not everyone needs it, but it may be worth considering if you have a family history of cancer or couldn’t easily cover out-of-pocket costs.',
  },
  '/children-grandchild-policies/': {
    crumb: 'Children\'s Life Insurance',
    section: 'none',
    // Rewritten October 2026 from Randy's carrier research (Gerber, Mutual of Omaha).
    quickAnswer:
      'Children’s life insurance is usually permanent whole life coverage that a parent, grandparent or guardian buys on a minor. It can last for life and build cash value. The details vary by insurance company, including who can apply, whether a parent must sign, who owns the policy and whether the child can buy more coverage later.',
    related: [{ href: '/burial-insurance/on-someone-else/' }],
  },
  // IUL articles: section IUL Playbook (/iul-book/, which keeps its own layout).
  '/iul-book/iul-church-members-faith-based-communities/': {
    section: 'iulPlaybook', crumb: 'IUL for Church Members',
    // Rewritten October 2026 from Randy's source packet (NAIC illustrations, IRS Pub. 525, Rev. Rul. 2007-38).
    quickAnswer:
      '“Kingdom Banking” and “Infinite Banking God’s Way” name a money strategy, not a different kind of insurance. The policy behind the pitch is usually an indexed universal life (IUL) policy, and religious framing doesn’t change a word of its contract. Before you buy, separate the guaranteed values from the illustrated assumptions, know the policy charges and how much you must pay in, and understand that a policy loan, a lapse or a surrender can create a tax bill. If you mainly need a death benefit, simpler coverage may fit better.',
  },
  '/iul-book/iul-military-members-veterans/': {
    crumb: 'IUL for Military and Veterans',
    section: 'iulPlaybook',
    quickAnswer:
      'For most military members and veterans, an indexed universal life (IUL) policy is an expensive gamble they don’t need. IUL gains are capped and reduced by fees, and the cost of insurance rises with age every year. If the policy underperforms, you may have to pay more to keep it in force or risk losing it altogether. An IUL suits only a narrow group of high-income earners comfortable reviewing and adjusting the plan every year. For nearly all veterans, whole life or term life insurance is the safer, smarter path.',
  },
  '/iul-book/iul-police-officers-firefighters/': {
    section: 'iulPlaybook', crumb: 'IULs for Police and Firefighters',
    quickAnswer:
      'For most police officers and firefighters, an indexed universal life (IUL) policy adds risk you don’t need. Caps limit your gains, fees erode your cash value, and the cost of insurance rises with age. Once the cash value runs too low, the insurer demands higher premiums, and the policy may lapse if you can’t pay them. An IUL works only for high-income buyers who can fund and manage it consistently for decades. Most police officers and firefighters do better with whole life or level term life insurance.',
  },
  '/iul-book/iuls-for-truckers/': {
    section: 'iulPlaybook', crumb: 'IULs for Truckers',
    quickAnswer:
      'For most truckers, an IUL is the wrong tool. Index caps and participation rates limit cash value growth, while the cost of insurance inside the policy increases each year. Missed or reduced payments during slow driving months drain the cash value, and once it drops too low, the policy can lapse unless additional premium is paid. Term life usually gives you far more coverage for the same money, while whole life or burial insurance gives stable, predictable protection that doesn’t depend on market performance.',
  },
  '/iul-book/teachers-indexed-universal-life-iul/': {
    section: 'iulPlaybook', crumb: 'IULs for Teachers',
    quickAnswer:
      'For most teachers, an indexed universal life (IUL) policy ends up more complicated and expensive than simpler options. The insurance company caps and controls your gains, and internal costs increase over time. If the policy underperforms, you may have to pay more just to keep it in force, and policy loans can trigger taxes if the policy lapses. Most teachers benefit from either level term life for income protection or final expense whole life for lifetime peace of mind.',
  },

  // Pillar guides (October 2026): standard article template, section Burial
  // Insurance.
  '/what-is-burial-insurance/': {
    section: 'burialInsurance',
    // Summarized from the article's own text (October 2026 pilot).
    quickAnswer:
      'Burial insurance is a type of whole life insurance designed to pay for the funeral, burial and other final expenses. It usually offers smaller coverage amounts and is easier to qualify for because most plans don’t require a medical exam. Coverage lasts a lifetime, and your premiums never change. Your beneficiary receives a tax-free check to use however they see fit.',
  },
  '/final-expense-life-insurance-complete-guide/': {
    crumb: 'Final Expense Guide',
    section: 'burialInsurance',
    quickAnswer:
      'Final expense life insurance is a type of whole life insurance designed to cover funeral costs, small debts, and end-of-life expenses. You pay a fixed monthly premium that stays the same for life, for coverage of usually $5,000 to $25,000, sometimes more. There’s no medical exam: you answer health questions and the insurance company checks your prescription history. If you qualify for level benefit coverage, the full death benefit pays from day one. Serious or recent health problems may mean a graded or modified plan, which limits the payout during its first years, or a guaranteed acceptance plan, which has a two-year waiting period for natural death.',
  },
  '/burial-insurance/top-10-final-expense-life-insurance-companies/': {
    crumb: 'Top 10 Final Expense Companies',
    section: 'burialInsurance',
    quickAnswer:
      'No single final expense company is best for everyone: your price and how easily you qualify depend on your age, health, medications, and state. Our top 10 list ranks the carriers we place clients with and shows each one’s product, issue ages, face amounts, and the health conditions it does and doesn’t accept. Most offer plans with first-day coverage, while the guaranteed issue plans on the list carry a two-year waiting period and make sense only if you can’t qualify for first-day coverage.',
  },
  '/buyers-guide/': { section: 'burialInsurance' },
  '/final-expense-life-insurance-pre-existing-conditions/': {
    section: 'burialInsurance',
    crumb: 'Pre-Existing Conditions',
    quickAnswer:
      'Yes, more often than most people think. Many common conditions still qualify for full first-day coverage, and many insurance companies accept past cancer, current COPD, a past heart attack or a stroke with first-day coverage. More serious or recent conditions can push you into graded or guaranteed issue plans with higher premiums and delayed payouts. Guaranteed issue plans skip all health questions, but every one has a mandatory two-year waiting period for natural causes.',
  },

  // E. A–Z hub.
  // It is the "Health Conditions" section page itself (COPD's parent crumb).
  '/a-z-health/': {
    section: 'none',
    crumb: 'Health Conditions',
    variant: 'hub',
    related: [
      { href: '/final-expense-life-insurance-pre-existing-conditions/' },
      { href: '/burial-insurance/life-insurance-with-no-waiting-period/' },
      { href: '/burial-insurance/guaranteed-issue-life-insurance-for-seniors/' },
      { href: '/a-z-companies/' },
    ],
  },
  // The "Company Reviews" section page itself (the review pages' parent crumb).
  '/a-z-companies/': {
    section: 'none',
    crumb: 'Company Reviews',
  },
};
