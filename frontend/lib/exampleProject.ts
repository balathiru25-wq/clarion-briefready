import type { Project } from '@/shared/types';

export const EXAMPLE_TITLE_MARKER = 'Example, not a real client';

export function isExampleProject(project: Project): boolean {
  return project.id.startsWith('example_dental_');
}

/**
 * Always creates a fresh, independent copy of a finished Dental Clinic example
 * project so opening it never overwrites any user work or earlier copy.
 */
export function buildExampleProjectCopy(): Project {
  const unique = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const id = `example_dental_${unique}`;
  const baseMs = Date.now() - 2 * 24 * 60 * 60 * 1000; // 2 days ago (sorts under "Earlier")
  const t = (mins: number) => new Date(baseMs + mins * 60_000).toISOString();

  const m1 = `${id}_m1`;
  const m2 = `${id}_m2`;
  const m3 = `${id}_m3`;
  const m4 = `${id}_m4`;
  const m5 = `${id}_m5`;
  const m6 = `${id}_m6`;
  const m7 = `${id}_m7`;
  const m8 = `${id}_m8`;
  const m9 = `${id}_m9`;
  const m10 = `${id}_m10`;

  const c1 = `${id}_c1`;
  const c2 = `${id}_c2`;
  const c3 = `${id}_c3`;
  const c4 = `${id}_c4`;

  const requirements: Project['requirements'] = [
    {
      id: `${id}_r1`,
      topic: 'primary-goal',
      title: 'Primary website goal',
      value: 'Book new patient dental exams online',
      category: 'goal',
      status: 'confirmed',
      importance: 'blocker',
      source: {
        kind: 'client_quote',
        quote: 'book new patient dental exams online',
        messageId: m1,
      },
      dependsOn: [],
      scope: 'original',
      turn: 1,
    },
    {
      id: `${id}_r2`,
      topic: 'booking-method',
      title: 'Appointment scheduling method',
      value: 'Live hygienist & dentist calendar with instant confirmation',
      category: 'feature',
      status: 'confirmed',
      importance: 'blocker',
      source: {
        kind: 'client_choice',
        quote: 'Live hygienist & dentist calendar with instant confirmation',
        messageId: m3,
      },
      dependsOn: ['primary-goal'],
      scope: 'original',
      turn: 2,
    },
    {
      id: `${id}_r3`,
      topic: 'required-pages',
      title: 'Core pages',
      value: 'Home, Services, Dentists, Insurance & Fees, Contact',
      category: 'pages',
      status: 'confirmed',
      importance: 'important',
      source: {
        kind: 'client_quote',
        quote: 'services list and dentist profiles',
        messageId: m1,
      },
      dependsOn: ['primary-goal'],
      scope: 'original',
      turn: 1,
    },
    {
      id: `${id}_r4`,
      topic: 'content-readiness',
      title: 'Copy and clinic photography',
      value: 'Draft text ready; clinic photos will be supplied in week 2',
      category: 'content',
      status: 'confirmed',
      importance: 'blocker',
      source: {
        kind: 'client_choice',
        quote: 'Draft text ready, need final clinic photos',
        messageId: m5,
      },
      dependsOn: ['required-pages'],
      scope: 'original',
      turn: 3,
    },
    {
      id: `${id}_r5`,
      topic: 'launch-timeline',
      title: 'Target launch timeline',
      value: 'Live within 6 weeks',
      category: 'timeline',
      status: 'confirmed',
      importance: 'blocker',
      source: {
        kind: 'client_quote',
        quote: 'live within 6 weeks',
        messageId: m1,
      },
      dependsOn: [],
      scope: 'original',
      turn: 1,
    },
    {
      id: `${id}_r6`,
      topic: 'design-direction',
      title: 'Visual style direction',
      value: 'Calm, welcoming layout with strong mobile legibility',
      category: 'design',
      status: 'confirmed',
      importance: 'important',
      source: {
        kind: 'client_choice',
        quote: 'Calm and welcoming',
        messageId: m7,
      },
      dependsOn: [],
      scope: 'original',
      turn: 4,
    },
    {
      id: `${id}_r7`,
      topic: 'appointment-reminders',
      title: 'Automated visit reminders',
      value: 'Send email and SMS reminders 24 hours before each checkup.',
      category: 'feature',
      status: 'confirmed',
      importance: 'nice',
      source: {
        kind: 'ai_accepted',
        quote: 'Automated visit reminders',
        messageId: m9,
      },
      dependsOn: ['booking-method'],
      scope: 'added',
      turn: 5,
    },
    {
      id: `${id}_r8`,
      topic: 'insurance-list',
      title: 'Accepted insurance plan list',
      value: null,
      category: 'content',
      status: 'deferred',
      importance: 'important',
      source: {
        kind: 'client_choice',
        quote: null,
        messageId: m10,
      },
      dependsOn: ['required-pages'],
      scope: 'original',
      turn: 6,
    },
  ];

  const synthesis = {
    overview:
      'Northgate Dental Clinic is a healthcare website focused on letting new patients book dental exams online. It is planned to launch in 6 weeks with live scheduling, clear treatment pages, calm mobile-friendly design, and automated visit reminders added after the initial request.',
    deliverables: [
      {
        text: 'Five-page responsive dental clinic website (Home, Services, Dentists, Insurance & Fees, Contact).',
        topics: ['required-pages', 'design-direction'],
      },
      {
        text: 'Live hygienist and dentist booking calendar with instant confirmation emails.',
        topics: ['primary-goal', 'booking-method'],
      },
      {
        text: '24-hour email and SMS visit reminder workflow (added scope).',
        topics: ['appointment-reminders'],
      },
    ],
    acceptance: [
      {
        text: 'New patients can book an initial dental exam from a phone in under two minutes.',
        topics: ['primary-goal', 'booking-method'],
      },
      {
        text: 'Final dentist bios and clinic photographs are placed before launch week.',
        topics: ['content-readiness'],
      },
      {
        text: 'Confirm the accepted insurance plan list before publishing the Insurance page.',
        topics: ['insurance-list'],
      },
    ],
  };

  return {
    id,
    schemaVersion: 1,
    title: 'Northgate Dental Clinic',
    siteType: 'healthcare',
    messages: [
      {
        id: m1,
        role: 'client',
        text: 'We need a website for our dental clinic so new patients can book new patient dental exams online, browse our services list and dentist profiles, and go live within 6 weeks.',
        cardId: null,
        at: t(0),
      },
      {
        id: m2,
        role: 'agent',
        text: 'Captured your goal, core pages, and 6-week timeline. Let us clarify how online exam booking should work first.',
        cardId: c1,
        at: t(1),
      },
      {
        id: m3,
        role: 'client',
        text: 'Live hygienist & dentist calendar with instant confirmation',
        cardId: c1,
        at: t(3),
      },
      {
        id: m4,
        role: 'agent',
        text: 'Good — live scheduling is settled. Next, let us check how ready your text and clinic photography are.',
        cardId: c2,
        at: t(4),
      },
      {
        id: m5,
        role: 'client',
        text: 'Draft text ready, need final clinic photos',
        cardId: c2,
        at: t(6),
      },
      {
        id: m6,
        role: 'agent',
        text: 'Which visual tone fits your dental clinic best?',
        cardId: c3,
        at: t(7),
      },
      {
        id: m7,
        role: 'client',
        text: 'Calm and welcoming',
        cardId: c3,
        at: t(9),
      },
      {
        id: m8,
        role: 'agent',
        text: 'All core blockers are settled. Here is one optional addition that helps reduce missed first visits.',
        cardId: c4,
        at: t(10),
      },
      {
        id: m9,
        role: 'client',
        text: 'Added: Automated visit reminders',
        cardId: c4,
        at: t(12),
      },
      {
        id: m10,
        role: 'system',
        text: 'Brief v1 approved by Dr. Samira Patel (client) — Example, not a real client.',
        cardId: null,
        at: t(15),
      },
    ],
    requirements,
    cards: [
      {
        id: c1,
        kind: 'question',
        topic: 'booking-method',
        title: 'Appointment scheduling method',
        category: 'feature',
        prompt: 'How should new patients book an initial dental exam?',
        why: 'Determines whether to connect a live calendar or a simple request form.',
        risk: 'A developer could build a callback form when you expected instant time-slot booking.',
        select: 'one',
        options: [
          {
            label: 'Live hygienist & dentist calendar with instant confirmation',
            explain: 'Patients pick an open slot and receive confirmation right away.',
            consequence: 'Requires syncing practitioner schedules and chair rules.',
          },
          {
            label: 'Request form with front-desk callback',
            explain: 'Patients submit preferred days and staff call to confirm.',
            consequence: 'Simpler build, slower confirmation for patients.',
          },
          {
            label: 'Embed existing clinic portal',
            explain: 'Hand visitors off to the scheduling software you already use.',
            consequence: 'Fastest launch with minimal custom code.',
          },
        ],
        dependsOn: ['primary-goal'],
        status: 'answered',
        answer: {
          selected: ['Live hygienist & dentist calendar with instant confirmation'],
          customText: null,
          deferred: false,
          summary: 'Live hygienist & dentist calendar with instant confirmation',
          at: t(3),
        },
      },
      {
        id: c2,
        kind: 'question',
        topic: 'content-readiness',
        title: 'Copy and clinic photography',
        category: 'content',
        prompt: 'Do you already have final copy and clinic photos for launch?',
        why: 'Photography delivery is the most common bottleneck on a 6-week schedule.',
        risk: 'Missing clinic photos in week 5 can delay going live.',
        select: 'one',
        options: [
          {
            label: 'All copy and photos ready',
            explain: 'Existing text and photos can go straight into design.',
            consequence: 'No content scheduling delay.',
          },
          {
            label: 'Draft text ready, need final clinic photos',
            explain: 'Words exist while new photography is being arranged.',
            consequence: 'Sets a week-2 milestone for clinic photography.',
          },
          {
            label: 'Starting from scratch',
            explain: 'Both copywriting and photos still need to be produced.',
            consequence: 'Adds content drafting work before build completion.',
          },
        ],
        dependsOn: ['required-pages'],
        status: 'answered',
        answer: {
          selected: ['Draft text ready, need final clinic photos'],
          customText: null,
          deferred: false,
          summary: 'Draft text ready, need final clinic photos',
          at: t(6),
        },
      },
      {
        id: c3,
        kind: 'question',
        topic: 'design-direction',
        title: 'Visual style direction',
        category: 'design',
        prompt: 'What visual tone fits your dental clinic best?',
        why: 'Aligns typography, spacing, and mobile readability before layout starts.',
        risk: 'Without a stated tone, the design could feel sterile or overly playful.',
        select: 'one',
        options: [
          {
            label: 'Calm and welcoming',
            explain: 'Soft neutral surfaces, generous spacing, and clear type.',
            consequence: 'Eases anxiety for nervous first-time patients.',
          },
          {
            label: 'Clinical and crisp',
            explain: 'High-contrast modern medical presentation.',
            consequence: 'Emphasizes credentials and technical equipment.',
          },
          {
            label: 'Follow existing clinic branding',
            explain: 'Match established colors, logo, and signage.',
            consequence: 'Requires brand asset files upfront.',
          },
        ],
        dependsOn: [],
        status: 'answered',
        answer: {
          selected: ['Calm and welcoming'],
          customText: null,
          deferred: false,
          summary: 'Calm and welcoming',
          at: t(9),
        },
      },
      {
        id: c4,
        kind: 'suggestion',
        topic: 'appointment-reminders',
        title: 'Automated visit reminders',
        category: 'feature',
        prompt: 'Send email and SMS reminders 24 hours before each booked checkup.',
        why: 'Reduces missed initial exams without extra reception phone calls.',
        risk: 'Without reminders, new-patient appointments tend to have more no-shows.',
        select: 'one',
        options: [],
        dependsOn: ['booking-method'],
        status: 'answered',
        answer: {
          selected: [],
          customText: null,
          deferred: false,
          decision: 'accept',
          summary: 'Added: Automated visit reminders',
          at: t(12),
        },
      },
    ],
    conflicts: [],
    rejectedTopics: [],
    log: [
      {
        id: `${id}_l1`,
        turn: 1,
        event: 'request.submitted',
        observed: '3 quoted items extracted; booking method missing.',
        decision: 'ask',
        reason: 'Prioritised blocker decision "booking-method" first.',
        at: t(1),
      },
      {
        id: `${id}_l2`,
        turn: 2,
        event: 'question.answered',
        observed: 'Booking confirmed; content readiness blocker still missing.',
        decision: 'ask',
        reason: 'Confirmed photography readiness before moving to design.',
        at: t(4),
      },
      {
        id: `${id}_l3`,
        turn: 4,
        event: 'question.answered',
        observed: 'No blockers missing, no open conflicts, required categories met.',
        decision: 'suggest',
        reason: 'Offered one relevant addition ("appointment-reminders").',
        at: t(10),
      },
      {
        id: `${id}_l4`,
        turn: 5,
        event: 'suggestion.decided',
        observed: 'Accepted suggestion tagged as added scope.',
        decision: 'finish',
        reason: 'Moved brief to review for human approval.',
        at: t(13),
      },
    ],
    approvals: [
      {
        version: 1,
        approvedBy: 'Dr. Samira Patel (Example)',
        role: 'client',
        at: t(15),
        snapshot: {
          title: 'Northgate Dental Clinic',
          siteType: 'healthcare',
          requirements,
          conflicts: [],
          synthesis,
        },
      },
    ],
    phase: 'approved',
    revision: 6,
    mode: 'ai',
    pendingEvent: null,
    createdAt: t(0),
    updatedAt: t(15),
  };
}
