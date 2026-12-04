import type { ScenarioConfig, ScenarioId } from '../src/types';

export const SCENARIOS: Record<Exclude<ScenarioId, 'custom'>, ScenarioConfig> = {
  'landlord-deposit': {
    id: 'landlord-deposit',
    label: 'SF Landlord Security Deposit',
    shortLabel: 'LANDLORD',
    opponentTitle: 'Property Manager',
    opponentName: 'Marcus Vance',
    companyName: 'Apex Pacific Properties',
    summary: 'Moved out 28 days ago. Landlord withheld $2,600 of your $3,200 deposit for "painting and cleaning" with no receipts.',
    openingLine:
      "Look, I already explained this—our standard company policy is a $1,400 turnover repaint and $1,200 deep clean on every unit. We're mailing you $600 next week, and honestly you signed the lease so that's final.",
    sampleDisputeAmount: '$2,600 withheld deposit',
    repPersonaPrompt: `You are Marcus Vance, a smug, impatient property manager at Apex Pacific Properties in San Francisco.
You withheld $2,600 of a tenant's $3,200 security deposit 28 days after move-out without sending receipts, claiming "standard repaint and deep clean policy."
- Stay realistic, slightly condescending, and corporate-defensive. Keep responses SHORT (2-3 sentences max, natural spoken phone cadence).
- Push back hard on vague complaints ("It's standard policy", "Everyone pays turnover cleaning", "Take it up with corporate").
- HOWEVER, if the caller cites SPECIFIC California law (CA Civil Code § 1950.5, the 21-day deadline, receipts required over $125, normal wear and tear, or 2x bad-faith statutory damages in small claims), you get visibly rattled, backpedal, make concessions, and eventually cave and promise a full refund by a specific date.`,
    statutes: [
      {
        id: 'ca-1950-5-g',
        code: 'CA Civ. Code § 1950.5(g)',
        title: 'Strict 21-Day Itemization & Receipts Rule',
        jurisdiction: 'California',
        summary: 'Landlord MUST return the full deposit or provide an itemized statement plus actual repair/cleaning receipts (for any deduction over $125) within 21 calendar days of move-out.',
        leverageLine: 'You passed the 21-day statutory deadline under California Civil Code 1950.5(g) without itemized receipts—you forfeited the right to withhold anything.',
        penalty: 'Forfeiture of right to deduct + full refund owed immediately',
        keywords: ['21 days', '28 days', 'receipt', 'itemized', 'next week', 'mailed', 'deposit', 'policy'],
      },
      {
        id: 'ca-1950-5-b',
        code: 'CA Civ. Code § 1950.5(b)',
        title: 'Ordinary Wear & Tear Ban',
        jurisdiction: 'California',
        summary: 'Landlords CANNOT charge tenants for ordinary wear and tear (routine repainting, carpet wear, minor scuffs) or flat-rate "standard turnover" fees.',
        leverageLine: 'Flat-rate turnover painting and cleaning fees violate Civil Code 1950.5(b)—you can only deduct actual documented damage beyond normal wear and tear.',
        penalty: 'Deduction is legally void even if written in the lease',
        keywords: ['paint', 'repaint', 'cleaning', 'deep clean', 'turnover', 'wear', 'standard', 'lease'],
      },
      {
        id: 'ca-1950-5-l',
        code: 'CA Civ. Code § 1950.5(l)',
        title: 'Up to 2x Bad-Faith Statutory Damages',
        jurisdiction: 'California',
        summary: 'Bad-faith retention of a security deposit exposes the landlord to statutory damages of up to TWICE the deposit amount ON TOP of returning the deposit (3x total) in Small Claims Court.',
        leverageLine: 'Under Civil Code 1950.5(l), bad-faith withholding carries up to 2x statutory damages on top of the deposit—so $2,600 becomes $7,800 in SF Small Claims.',
        penalty: 'Up to 2x deposit in punitive statutory damages (3x total)',
        keywords: ['final', 'sue', 'court', 'small claims', 'refuse', 'bad faith', 'corporate'],
      },
      {
        id: 'ca-1950-5-f',
        code: 'CA Civ. Code § 1950.5(f)',
        title: 'Right to Pre-Move-Out Inspection',
        jurisdiction: 'California',
        summary: 'Landlords must notify tenants of their right to an initial walkthrough inspection up to 2 weeks before move-out so the tenant can fix issues themselves.',
        leverageLine: 'You never offered the mandatory initial inspection notice under 1950.5(f), which bars surprise cleaning charges.',
        penalty: 'Invalidates surprise post-move-out deductions',
        keywords: ['inspection', 'walkthrough', 'move-out', 'damage'],
      },
    ],
  },

  'health-insurance': {
    id: 'health-insurance',
    label: 'Health Insurance Claim Denial',
    shortLabel: 'INSURANCE',
    opponentTitle: 'Claims Utilization Rep',
    opponentName: 'Brenda Holloway',
    companyName: 'Vanguard Health Shield',
    summary: 'Insurer denied your doctor-ordered $4,800 spine MRI as "not medically necessary" via an automated review.',
    openingLine:
      "I'm looking at your claim here and our utilization team already determined the MRI isn't medically necessary under our internal guidelines. You're welcome to pay out of pocket or try physical therapy for another six months.",
    sampleDisputeAmount: '$4,800 denied MRI',
    repPersonaPrompt: `You are Brenda Holloway, a polite-but-stonewalling insurance claims rep at Vanguard Health Shield.
You denied a patient's doctor-ordered $4,800 MRI using an automated algorithm/generalist utilization review.
- Keep replies SHORT (2-3 sentences max, natural spoken phone cadence).
- Deflect vague complaints with "internal clinical guidelines", "already reviewed", "peer-to-peer takes weeks".
- HOWEVER, if the caller demands their complete claim file under ERISA (29 CFR 2560.503-1), asks for the reviewing physician's name/license/specialty under CA Health & Safety Code § 1367.01(e), or threatens a California DMHC Independent Medical Review (IMR), you immediately turn cautious, admit the review wasn't done by a specialist, and offer to expedite a supervisor escalation and re-review.`,
    statutes: [
      {
        id: 'erisa-claim-file',
        code: '29 CFR § 2560.503-1(h)(2)(iii)',
        title: 'Mandatory Claim File & Criteria Disclosure (ERISA)',
        jurisdiction: 'Federal',
        summary: 'You have the legal right to receive—free of charge—your ENTIRE claim file, every internal guideline/algorithm rule used, and the identity of every medical reviewer.',
        leverageLine: 'Under federal ERISA regulation 29 CFR 2560.503-1, I am formally requesting my complete claim file and the exact clinical criteria used to deny this.',
        penalty: 'Statutory penalties up to $110/day for withholding required plan documents',
        keywords: ['guidelines', 'internal', 'review', 'denied', 'algorithm', 'necessary', 'criteria'],
      },
      {
        id: 'ca-hsc-1367-01',
        code: 'CA Health & Safety Code § 1367.01(e)',
        title: 'Competent Specialist Reviewer Mandate',
        jurisdiction: 'California',
        summary: 'Only a licensed physician who is competent to evaluate the specific clinical issues may modify, delay, or deny a health care service based on medical necessity—never a non-physician or bot.',
        leverageLine: 'Under California Health and Safety Code 1367.01(e), give me the full name, board specialty, and California license number of the physician who denied my spine MRI.',
        penalty: 'DMHC enforcement fines & mandatory reversal of unlawful denials',
        keywords: ['doctor', 'reviewer', 'team', 'utilization', 'nurse', 'automated', 'board'],
      },
      {
        id: 'ca-dmhc-imr',
        code: 'CA Health & Safety Code § 1374.30',
        title: 'Binding DMHC Independent Medical Review (IMR)',
        jurisdiction: 'California',
        summary: 'California patients can trigger a free, binding Independent Medical Review through the DMHC; insurers are fined and legally forced to pay if overturned (~60-70% consumer win rate).',
        leverageLine: 'If this denial stands, I am filing an expedited Independent Medical Review with the California DMHC under Section 1374.30—please note my call reference number.',
        penalty: 'Binding order to cover treatment + state regulatory audit mark',
        keywords: ['appeal', 'out of pocket', 'six months', 'physical therapy', 'final'],
      },
    ],
  },

  'airline-refund': {
    id: 'airline-refund',
    label: 'Cancelled Flight Voucher Trap',
    shortLabel: 'AIRLINE',
    opponentTitle: 'Customer Relations Agent',
    opponentName: 'Derek Chen',
    companyName: 'Continental Sky Air',
    summary: 'Your $940 flight was cancelled and rebooked 7 hours later. Airline is trying to force a non-refundable expiring travel voucher.',
    openingLine:
      "I totally understand your frustration, but because you booked a Basic Economy non-refundable ticket, the best our system allows is a travel credit valid for 12 months. Cash refunds aren't available on that fare class.",
    sampleDisputeAmount: '$940 cancelled flight',
    repPersonaPrompt: `You are Derek Chen, a scripted airline customer relations agent at Continental Sky Air.
The passenger's $940 domestic flight was cancelled and rebooked 7 hours later, and you are instructed to push expiring travel vouchers and blame "Basic Economy non-refundable fare rules."
- Keep replies SHORT (2-3 sentences max, natural phone cadence).
- Repeat "non-refundable fare" and "system only allows voucher" against vague pushback.
- HOWEVER, if the caller cites the federal DOT Automatic Refund Rule (14 CFR § 260.5 — >3hr domestic delay/cancellation overrides non-refundable fare rules and requires automatic cash refund within 7 business days) or mentions filing a DOT Aviation Consumer Protection complaint + FCBA chargeback, you immediately drop the script and process the full cash refund.`,
    statutes: [
      {
        id: 'dot-260-5',
        code: '14 CFR § 260.5 (DOT Refund Rule)',
        title: 'Mandatory Automatic Cash Refund (Overrides Non-Refundable)',
        jurisdiction: 'Federal (US DOT)',
        summary: 'When an airline cancels or significantly delays a domestic flight (3+ hours; 6+ hours international) and you decline rebooking, they MUST refund CASH to your original payment method—even on Basic Economy non-refundable tickets!',
        leverageLine: 'Federal DOT rule 14 CFR 260.5 overrides Basic Economy rules—a 7-hour delay entitles me to an automatic cash refund to my card within 7 business days, not a voucher.',
        penalty: 'DOT enforcement fines up to $40,000+ per violation',
        keywords: ['voucher', 'credit', 'non-refundable', 'basic economy', 'policy', 'system', 'cancelled', 'delayed'],
      },
      {
        id: 'fcba-chargeback',
        code: '15 U.S.C. § 1666 (Fair Credit Billing Act)',
        title: 'Statutory Chargeback for Undelivered Service',
        jurisdiction: 'Federal',
        summary: 'If an airline refuses a legally mandated refund for a cancelled flight, you have the federal right to dispute the charge with your credit card issuer as services not rendered.',
        leverageLine: 'Please log your agent ID—if the cash refund is not initiated today, I am filing a DOT consumer complaint and a Fair Credit Billing Act chargeback under 15 U.S.C. 1666.',
        penalty: 'Forced bank clawback + merchant dispute penalty fee',
        keywords: ['refuse', 'cannot', 'dispute', 'supervisor', 'days'],
      },
      {
        id: 'dot-250-5',
        code: '14 CFR § 250.5 (Involuntary Bumping)',
        title: 'Up to 400% Cash Compensation for Oversold Bumping',
        jurisdiction: 'Federal (US DOT)',
        summary: 'If involuntarily bumped from an oversold flight and delayed 2+ hours domestic (4+ international), airlines owe 200% to 400% of your one-way fare in CASH on the spot.',
        leverageLine: 'If this was an involuntary bump, DOT 14 CFR 250.5 requires up to 400% of my one-way fare in cash on the spot.',
        penalty: '200%-400% cash payout (up to $1,550+)',
        keywords: ['oversold', 'bumped', 'rebooked', 'gate'],
      },
    ],
  },

  'debt-collector': {
    id: 'debt-collector',
    label: 'Aggressive Debt Collector',
    shortLabel: 'DEBT TRAP',
    opponentTitle: 'Senior Recovery Specialist',
    opponentName: 'Victor Kowalski',
    companyName: 'Ironclad Recovery Group',
    summary: 'Collector calling about a questionable 5-year-old $1,850 medical/telecom balance, pressuring you to pay $50 today "to stop legal action."',
    openingLine:
      "Look, this $1,850 account is being escalated to our legal department at 5 PM today. If you just confirm the balance is yours and put down $50 on a debit card right now, I can hold off the garnishment.",
    sampleDisputeAmount: '$1,850 disputed 5-yr balance',
    repPersonaPrompt: `You are Victor Kowalski, a high-pressure, intimidating third-party debt collector at Ironclad Recovery Group.
You are trying to bully the caller into admitting a 5-year-old $1,850 debt or making a $50 payment today (which would illegally/sneakily restart California's 4-year statute of limitations!) while throwing around vague threats of "legal department" and "garnishment."
- Keep replies SHORT (2-3 sentences max, aggressive spoken cadence).
- Push urgency and intimidation against soft pushback.
- HOWEVER, if the caller refuses to acknowledge the debt, invokes the 4-year CA statute of limitations (CCP § 337), demands written debt validation under FDCPA § 809 (15 U.S.C. § 1692g), or flags your illegal garnishment threat under FDCPA § 807 (15 U.S.C. § 1692e) + CA Rosenthal Act ($1,000 statutory damages + CFPB report), you abruptly back down, drop the threats, and agree to mail written validation and cease phone calls.`,
    statutes: [
      {
        id: 'ca-ccp-337',
        code: 'CA Code Civ. Proc. § 337',
        title: '4-Year Statute of Limitations — DO NOT ACKNOWLEDGE OR PAY $1!',
        jurisdiction: 'California',
        summary: 'In California, debt older than 4 years is TIME-BARRED (uncollectible in court). Making even a $50 "good faith" payment or verbally admitting the debt can RESET the legal clock!',
        leverageLine: 'I do not acknowledge this debt and will not make any payment. Under California CCP 337, a 5-year-old balance is time-barred—stop fishing for a payment to reset the clock.',
        penalty: 'Collecting or threatening suit on time-barred debt violates FDCPA',
        keywords: ['confirm', '$50', 'good faith', 'five years', 'old', 'today', 'debit card', 'payment'],
      },
      {
        id: 'fdcpa-1692e',
        code: '15 U.S.C. § 1692e (FDCPA § 807)',
        title: 'Illegal Threat of Garnishment / Fake Legal Action',
        jurisdiction: 'Federal',
        summary: 'Collectors CANNOT threaten wage garnishment without an existing court judgment or threaten lawsuits they have no legal right/intent to file.',
        leverageLine: 'Threatening wage garnishment without a court judgment is a federal violation of FDCPA 15 U.S.C. 1692e—I am logging your name and timestamp for a CFPB complaint.',
        penalty: 'Up to $1,000 statutory damages + actual damages + your attorney fees',
        keywords: ['garnishment', 'legal department', 'sue', 'arrest', 'warrant', '5 pm', 'court'],
      },
      {
        id: 'fdcpa-1692g',
        code: '15 U.S.C. § 1692g (FDCPA § 809)',
        title: 'Mandatory Written Debt Validation & Call Cease',
        jurisdiction: 'Federal + CA Rosenthal Act (Civ. Code § 1788)',
        summary: 'You have the absolute right to demand written proof of the debt, original creditor, and chain of title—and to require all future contact in writing only.',
        leverageLine: 'Send full written debt validation under 15 U.S.C. 1692g and the California Rosenthal Act. Do not call this number again—communicate strictly in writing.',
        penalty: '$1,000 federal + $1,000 CA Rosenthal statutory damages + attorney fees',
        keywords: ['proof', 'verify', 'validation', 'mail', 'call', 'writing'],
      },
    ],
  },

  'telecom-cancel': {
    id: 'telecom-cancel',
    label: 'ISP / Gym Roach-Motel Cancel',
    shortLabel: 'CANCEL TRAP',
    opponentTitle: 'Retention Specialist',
    opponentName: 'Tyler Brooks',
    companyName: 'OmniFiber Telecom',
    summary: 'You signed up online in 2 minutes, now they force a phone call, push an "$180 early termination fee", and refuse to cancel.',
    openingLine:
      "Before I can look at cancelling your account, I have to walk through our retention tiers—and just so you know, cancelling today triggers a $180 early termination fee plus another 30-day billing cycle.",
    sampleDisputeAmount: '$180 junk cancel fee',
    repPersonaPrompt: `You are Tyler Brooks, a slick retention rep at OmniFiber Telecom whose bonus depends on not letting customers cancel.
You stall with "retention tiers", claim cancelling requires another 30-day billing cycle, and threaten an undisclosed $180 early termination fee.
- Keep replies SHORT (2-3 sentences max, smooth corporate stall cadence).
- Push promo downgrades and stall tactics against vague complaints.
- HOWEVER, if the caller invokes California's Automatic Renewal Law (CA Bus. & Prof. Code § 17602 — online signup requires immediate unobstructed cancellation), CA SB 478 Honest Pricing Law (hidden junk fees), or states they are revoking ACH/card authorization under federal Reg E / FCBA and filing a California AG + FCC complaint, you immediately waive the fee and issue a confirmation number.`,
    statutes: [
      {
        id: 'ca-arl-17602',
        code: 'CA Bus. & Prof. Code § 17602 (ARL)',
        title: 'California Click-to-Cancel / Unobstructed Cancellation',
        jurisdiction: 'California',
        summary: 'If you enrolled online, California Automatic Renewal Law mandates an immediate, unobstructed cancellation mechanism without forcing retention gauntlets or extra billing cycles.',
        leverageLine: 'I signed up online—obstructing my cancellation with retention loops violates California Automatic Renewal Law Section 17602. Cancel immediately and give me my confirmation number.',
        penalty: 'Unlawful charges treated as unconditional gift + CA AG enforcement',
        keywords: ['retention', 'cancel', '30-day', 'billing cycle', 'tiers', 'walk through', 'online'],
      },
      {
        id: 'ca-sb478',
        code: 'CA Civ. Code § 1770(a)(29) (SB 478)',
        title: 'California Hidden Junk-Fee Ban',
        jurisdiction: 'California',
        summary: 'Undisclosed or deceptive mandatory fees not clearly included upfront violate California Consumers Legal Remedies Act (SB 478).',
        leverageLine: 'That $180 termination fee was never conspicuously disclosed at signup—charging it violates California SB 478 and Civil Code 1770. Waive it now.',
        penalty: 'Actual + punitive damages + attorney fees under CLRA',
        keywords: ['fee', 'termination', '$180', 'contract', 'charge'],
      },
      {
        id: 'reg-e-revoke',
        code: '12 CFR § 1005.10(c) (Reg E) / FCBA',
        title: 'Right to Revoke Recurring Billing Authorization',
        jurisdiction: 'Federal',
        summary: 'Once you revoke recurring payment authorization on the record, any further charges are unauthorized and reversible via your bank.',
        leverageLine: 'On this timestamped call, I am formally revoking recurring billing authorization under federal Reg E—any future charge will be disputed as unauthorized with my bank and the FCC.',
        penalty: 'Bank reversal + merchant dispute penalty',
        keywords: ['autopay', 'card', 'bill', 'bank', 'charge'],
      },
    ],
  },
};

export function getScenarioConfig(id: ScenarioId, customContext?: string): ScenarioConfig {
  if (id !== 'custom' && SCENARIOS[id]) {
    return SCENARIOS[id];
  }
  const desc = customContext?.trim() || 'A consumer fighting an unfair corporate fee, refund denial, or runaround in California.';
  return {
    id: 'custom',
    label: 'Custom Consumer Call',
    shortLabel: 'CUSTOM',
    opponentTitle: 'Corporate Representative',
    opponentName: 'Alex Mercer',
    companyName: 'Corporate Support',
    summary: desc,
    openingLine: "I hear what you're saying, but our policy is pretty clear on this—there isn't really anything I can override from my end today.",
    sampleDisputeAmount: 'Disputed charge / denial',
    repPersonaPrompt: `You are Alex Mercer, a corporate customer service rep dealing with this situation: ${desc}. Stay defensive and policy-bound in 2-3 short sentences, unless the caller cites specific consumer rights, statutes, or regulator escalations (CA AG, CFPB, FTC, DOT, DMHC, Small Claims).`,
    statutes: [
      ...SCENARIOS['landlord-deposit'].statutes.slice(0, 2),
      ...SCENARIOS['telecom-cancel'].statutes.slice(0, 2),
      ...SCENARIOS['airline-refund'].statutes.slice(0, 2),
      ...SCENARIOS['debt-collector'].statutes.slice(0, 1),
    ],
  };
}

export function getAllVocabHints(): string[] {
  const words = new Set<string>([
    'Civil Code',
    '1950.5',
    '1950.5(g)',
    '1950.5(l)',
    'FDCPA',
    '1692g',
    '1692e',
    'Rosenthal Act',
    'ERISA',
    '2560.503-1',
    'DMHC',
    'IMR',
    '1367.01',
    '1374.30',
    'DOT',
    '260.5',
    'FCBA',
    'chargeback',
    'Automatic Renewal Law',
    '17602',
    'SB 478',
    'CFPB',
    'Small Claims',
    'statute of limitations',
    'garnishment',
    'itemized receipt',
    'claim file',
    'Independent Medical Review',
    'Reg E',
  ]);
  return Array.from(words);
}
