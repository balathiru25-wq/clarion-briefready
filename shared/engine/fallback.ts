import type {
  AgentProposal,
  Category,
  Importance,
  Project,
  ProposalFoundItem,
  ProposalGapItem,
  Requirement,
  SiteType,
} from '@/shared/types';
import { countDependents, toKebabTopic } from './impact';
import {
  canFinish,
  computeProgress,
  countQuestionsAsked,
} from './progress';
import { emptyProposalCard, quoteExistsInClientMessages } from './validate';

interface QuestionTemplate {
  topic: string;
  title: string;
  category: Category;
  importance: Importance;
  prompt: string;
  why: string;
  risk: string;
  select: 'one' | 'many';
  dependsOn: string[];
  options: { label: string; explain: string; consequence: string }[];
}

const GENERAL_QUESTIONS: QuestionTemplate[] = [
  {
    topic: 'primary-goal',
    title: 'Primary website goal',
    category: 'goal',
    importance: 'blocker',
    prompt: 'What is the single most important outcome you want from this website?',
    why: 'Every page layout, call to action, and feature flows from this primary goal.',
    risk: 'Without a clear main goal, a developer might build a brochure when you needed direct actions.',
    select: 'one',
    dependsOn: [],
    options: [
      {
        label: 'Capture bookings, orders, or enquiries',
        explain: 'Visitors take a direct action to become customers.',
        consequence: 'Prioritizes conversion flows and clear next steps.',
      },
      {
        label: 'Sell products or memberships online',
        explain: 'Visitors browse offers and complete checkout on the site.',
        consequence: 'Centers the site around catalog and checkout workflows.',
      },
      {
        label: 'Showcase work and build credibility',
        explain: 'Visitors review examples and reach out when ready.',
        consequence: 'Emphasizes visual presentation and contact access.',
      },
      {
        label: 'Share clear information and updates',
        explain: 'Visitors find schedules, details, and answers quickly.',
        consequence: 'Focuses on simple navigation and easy reading.',
      },
    ],
  },
  {
    topic: 'target-audience',
    title: 'Target audience',
    category: 'goal',
    importance: 'important',
    prompt: 'Who are the primary visitors this website should serve?',
    why: 'Tone, navigation simplicity, and mobile priority depend on who visits.',
    risk: 'Designing for the wrong audience can bury the details your actual visitors look for first.',
    select: 'one',
    dependsOn: ['primary-goal'],
    options: [
      {
        label: 'Local everyday customers',
        explain: 'People nearby searching on phones for quick details.',
        consequence: 'Puts mobile speed, location, and hours front and center.',
      },
      {
        label: 'Business or professional buyers',
        explain: 'Decision-makers comparing options before reaching out.',
        consequence: 'Highlights credentials, clarity, and structured forms.',
      },
      {
        label: 'Returning members or clients',
        explain: 'People who already know you and visit repeatedly.',
        consequence: 'Prioritizes quick repeat actions and direct links.',
      },
    ],
  },
  {
    topic: 'main-action',
    title: 'Main visitor action',
    category: 'feature',
    importance: 'blocker',
    prompt: 'How should visitors complete their main action on the site?',
    why: 'Determines whether to build a simple form, live booking, or direct checkout.',
    risk: 'Leaving the workflow vague can result in a manual form when you expected instant self-service.',
    select: 'one',
    dependsOn: ['primary-goal'],
    options: [
      {
        label: 'Guided request or enquiry form',
        explain: 'Visitors send details and your team follows up directly.',
        consequence: 'Simpler build with no payment gateway needed.',
      },
      {
        label: 'Self-service online booking or checkout',
        explain: 'Visitors pick options and confirm immediately online.',
        consequence: 'Requires availability rules and confirmation steps.',
      },
      {
        label: 'Link or embed an existing tool',
        explain: 'Hand visitors off to a platform you already use.',
        consequence: 'Fastest launch with lower custom effort.',
      },
    ],
  },
  {
    topic: 'required-pages',
    title: 'Core pages and structure',
    category: 'pages',
    importance: 'important',
    prompt: 'Which core pages must be ready for launch?',
    why: 'Defines the sitemap and content checklist before design starts.',
    risk: 'Missing page scope causes late surprises when text or photos are needed before launch.',
    select: 'many',
    dependsOn: ['primary-goal'],
    options: [
      {
        label: 'Home and overview',
        explain: 'Main landing page explaining value and primary action.',
        consequence: 'Sets the main entry page and navigation bar.',
      },
      {
        label: 'Offers, menu, or catalog',
        explain: 'Structured overview of what you provide.',
        consequence: 'Adds reusable listing sections or pages.',
      },
      {
        label: 'About and team',
        explain: 'Background, credentials, and story.',
        consequence: 'Requires short bios or overview copy.',
      },
      {
        label: 'Contact and location',
        explain: 'Hours, address, phone, and enquiry form.',
        consequence: 'Includes form validation and contact routing.',
      },
    ],
  },
  {
    topic: 'content-owner',
    title: 'Content owner and readiness',
    category: 'content',
    importance: 'blocker',
    prompt: 'Who will provide the page text and photos before launch?',
    why: 'Content readiness is the most common cause of launch delays.',
    risk: 'Assuming content is ready can stall development once layouts are built.',
    select: 'one',
    dependsOn: [],
    options: [
      {
        label: 'Our team already has text and photos',
        explain: 'Existing copy and images can be handed over right away.',
        consequence: 'Design and build can proceed with real content.',
      },
      {
        label: 'Our team will write text; photos needed',
        explain: 'Draft wording is covered, but visuals need sourcing.',
        consequence: 'Adds time for photography or image selection.',
      },
      {
        label: 'Need help preparing text and visuals',
        explain: 'Starting mostly from scratch on page content.',
        consequence: 'Includes a content drafting phase before launch.',
      },
    ],
  },
  {
    topic: 'design-direction',
    title: 'Visual style direction',
    category: 'design',
    importance: 'important',
    prompt: 'What visual style fits your brand best?',
    why: 'Aligns expectations early on typography, spacing, and imagery.',
    risk: 'Without a stated style, the first draft may feel too formal or too playful.',
    select: 'one',
    dependsOn: [],
    options: [
      {
        label: 'Clean and minimal',
        explain: 'Generous white space, crisp typography, and restrained color.',
        consequence: 'Keeps attention on core content and actions.',
      },
      {
        label: 'Warm and approachable',
        explain: 'Friendly typography and inviting real photography.',
        consequence: 'Highlights hospitality and personal trust.',
      },
      {
        label: 'Bold and editorial',
        explain: 'Strong headlines and expressive visual framing.',
        consequence: 'Relies on high-quality photography to carry layouts.',
      },
      {
        label: 'Follow existing brand guidelines',
        explain: 'Match established colors, logo, and fonts.',
        consequence: 'Needs your brand assets before visual design starts.',
      },
    ],
  },
  {
    topic: 'launch-timeline',
    title: 'Target launch timeline',
    category: 'timeline',
    importance: 'blocker',
    prompt: 'When do you need the website live?',
    why: 'Timeline determines what ships in version one versus later updates.',
    risk: 'An unstated deadline can produce a plan that takes twice as long as you have.',
    select: 'one',
    dependsOn: [],
    options: [
      {
        label: 'Within 2 to 4 weeks',
        explain: 'Fast launch focused on core pages and one main workflow.',
        consequence: 'Keeps scope lean and depends on ready content.',
      },
      {
        label: 'Within 1 to 2 months',
        explain: 'Standard schedule with time for design review and testing.',
        consequence: 'Fits custom workflows and staged feedback.',
      },
      {
        label: '2 to 3 months or flexible',
        explain: 'Unhurried schedule aligned to a wider launch or rebrand.',
        consequence: 'Allows content creation and extra polish.',
      },
    ],
  },
  {
    topic: 'budget-range',
    title: 'Budget range',
    category: 'budget',
    importance: 'nice',
    prompt: 'What rough budget range should this plan stay within?',
    why: 'Helps decide between custom build options and simpler ready-made tools.',
    risk: 'Without a rough range, recommendations may overshoot what makes sense right now.',
    select: 'one',
    dependsOn: [],
    options: [
      {
        label: 'Lean starter budget',
        explain: 'Focus strictly on essential pages and proven tools.',
        consequence: 'Favors fast setup over custom integrations.',
      },
      {
        label: 'Standard business project',
        explain: 'Room for tailored design and one core online workflow.',
        consequence: 'Balances custom layout with practical tools.',
      },
      {
        label: 'Larger custom build',
        explain: 'Supports custom workflows, integrations, or phased features.',
        consequence: 'Enables deeper tailoring and extended testing.',
      },
    ],
  },
];

// --- Branching domain question sets ---

const ORDERING_ROOT: QuestionTemplate = {
  topic: 'ordering-method',
  title: 'Ordering method',
  category: 'feature',
  importance: 'blocker',
  prompt: 'How should customers place an order on the website?',
  why: 'The ordering path determines payments, delivery rules, and staff workflow.',
  risk: 'Building a shopping cart when you only wanted WhatsApp or phone orders adds unnecessary complexity.',
  select: 'one',
  dependsOn: [],
  options: [
    {
      label: 'Cart and online checkout',
      explain: 'Customers add items to a cart and submit orders on the site.',
      consequence: 'Adds payment method and delivery area decisions.',
    },
    {
      label: 'WhatsApp ordering',
      explain: 'Customers tap to send a pre-filled order message on WhatsApp.',
      consequence: 'Adds message format and order confirmation steps.',
    },
    {
      label: 'Phone ordering',
      explain: 'Website displays the menu and directs callers to phone in.',
      consequence: 'Adds ordering hours and who answers calls.',
    },
    {
      label: 'In-store pickup only',
      explain: 'Simple order-ahead request for counter collection.',
      consequence: 'Adds pickup timing and confirmation workflow.',
    },
  ],
};

const ORDERING_CART_BRANCH: QuestionTemplate[] = [
  {
    topic: 'payment-method',
    title: 'Payment method',
    category: 'payment',
    importance: 'blocker',
    prompt: 'How should customers pay at checkout?',
    why: 'Payment setup determines gateway accounts, receipts, and tax handling.',
    risk: 'Building cash-only checkout when you expected online UPI or cards causes launch delays.',
    select: 'many',
    dependsOn: ['ordering-method'],
    options: [
      {
        label: 'UPI and instant bank transfer',
        explain: 'Fast local payments directly at checkout.',
        consequence: 'Requires a payment gateway supporting UPI.',
      },
      {
        label: 'Credit and debit cards',
        explain: 'Standard online card checkout with receipts.',
        consequence: 'Requires merchant verification and refund handling.',
      },
      {
        label: 'Cash on delivery or pickup',
        explain: 'Customers pay in person when receiving the order.',
        consequence: 'Skips online gateway setup for those orders.',
      },
    ],
  },
  {
    topic: 'delivery-area',
    title: 'Delivery area and fulfillment',
    category: 'operations',
    importance: 'important',
    prompt: 'Where should cart orders be fulfilled or delivered?',
    why: 'Defines shipping zones, delivery fees, or pickup limits.',
    risk: 'Accepting orders outside your service area leads to cancelled orders and unhappy customers.',
    select: 'one',
    dependsOn: ['ordering-method'],
    options: [
      {
        label: 'Local city delivery and pickup',
        explain: 'Deliver within nearby postcodes plus store pickup.',
        consequence: 'Adds postcode/radius check and local delivery fee rules.',
      },
      {
        label: 'Pickup only',
        explain: 'Customers collect orders from your location.',
        consequence: 'Keeps checkout simple with no delivery zones.',
      },
      {
        label: 'Nationwide shipping',
        explain: 'Ship packaged orders across the country via courier.',
        consequence: 'Adds shipping rate rules and tracking emails.',
      },
    ],
  },
];

const ORDERING_WHATSAPP_BRANCH: QuestionTemplate[] = [
  {
    topic: 'whatsapp-message-format',
    title: 'WhatsApp message format',
    category: 'feature',
    importance: 'blocker',
    prompt: 'What details should the pre-filled WhatsApp order message include?',
    why: 'A structured message saves back-and-forth when staff prepare orders.',
    risk: 'Unstructured messages leave out quantities, pickup time, or address.',
    select: 'many',
    dependsOn: ['ordering-method'],
    options: [
      {
        label: 'Item list and quantities',
        explain: 'Include every chosen product and count.',
        consequence: 'Makes order messages immediately actionable.',
      },
      {
        label: 'Pickup or delivery address',
        explain: 'Ask customers to specify collection or drop-off details.',
        consequence: 'Reduces follow-up questions before dispatch.',
      },
      {
        label: 'Preferred date or time slot',
        explain: 'Let customers note when they need the order.',
        consequence: 'Helps staff schedule prep times accurately.',
      },
    ],
  },
  {
    topic: 'order-confirmation',
    title: 'WhatsApp order confirmation',
    category: 'operations',
    importance: 'important',
    prompt: 'How will customers know their WhatsApp order is confirmed?',
    why: 'Clear expectations prevent missed or duplicate orders.',
    risk: 'Customers may assume an order is booked the moment they send the message.',
    select: 'one',
    dependsOn: ['ordering-method'],
    options: [
      {
        label: 'Staff reply manually on WhatsApp',
        explain: 'Your team confirms availability and final total by chat.',
        consequence: 'Site shows clear wording that orders confirm upon reply.',
      },
      {
        label: 'Quick automated greeting plus staff reply',
        explain: 'WhatsApp Business sends an instant acknowledgement.',
        consequence: 'Reassures customers while keeping approval manual.',
      },
      {
        label: 'Send payment link after reviewing items',
        explain: 'Confirm stock first, then share a payment link.',
        consequence: 'Avoids refunds when an item sells out.',
      },
    ],
  },
];

const ORDERING_PHONE_BRANCH: QuestionTemplate[] = [
  {
    topic: 'order-hours',
    title: 'Phone ordering hours',
    category: 'operations',
    importance: 'blocker',
    prompt: 'During which hours should customers call to place orders?',
    why: 'Prevents missed calls and frustrated customers outside business hours.',
    risk: 'Showing a prominent call button with no hours leads to unanswered calls after closing.',
    select: 'one',
    dependsOn: ['ordering-method'],
    options: [
      {
        label: 'Same as regular opening hours',
        explain: 'Accept phone orders whenever the business is open.',
        consequence: 'Displays opening hours alongside the phone button.',
      },
      {
        label: 'Specific cutoff time before close',
        explain: 'Stop accepting same-day orders earlier to allow prep time.',
        consequence: 'Shows a clear daily order cutoff note.',
      },
      {
        label: 'Advance days only (scheduled orders)',
        explain: 'Take orders a day or more ahead rather than same-day.',
        consequence: 'Sets clear lead-time wording next to the number.',
      },
    ],
  },
  {
    topic: 'order-contact-person',
    title: 'Who answers phone orders',
    category: 'operations',
    importance: 'important',
    prompt: 'Who answers the phone orders line and handles follow-ups?',
    why: 'Clarifies whether the site lists one main desk or separate lines.',
    risk: 'Sending all calls to one number during rush hours can drop orders if backup handling is unclear.',
    select: 'one',
    dependsOn: ['ordering-method'],
    options: [
      {
        label: 'Front counter or reception desk',
        explain: 'One main staff phone handles orders during service.',
        consequence: 'Uses a single primary call button.',
      },
      {
        label: 'Dedicated order coordinator',
        explain: 'A separate number or staff member manages orders.',
        consequence: 'Shows a dedicated orders contact separate from general enquiries.',
      },
      {
        label: 'Owner or small rotating team',
        explain: 'Shared line with missed-call callback expectations.',
        consequence: 'Adds a short callback note and fallback email.',
      },
    ],
  },
];

const ORDERING_PICKUP_BRANCH: QuestionTemplate[] = [
  {
    topic: 'pickup-timing',
    title: 'Pickup timing rules',
    category: 'operations',
    importance: 'blocker',
    prompt: 'How should customers choose their pickup time?',
    why: 'Prevents queues and last-minute unfulfilled orders.',
    risk: 'Customers might arrive right after ordering if no lead time is shown.',
    select: 'one',
    dependsOn: ['ordering-method'],
    options: [
      {
        label: 'Next-available pickup with minimum lead time',
        explain: 'Show a clear ready-in window such as 30 to 45 minutes.',
        consequence: 'Simple display with clear prep expectations.',
      },
      {
        label: 'Selectable time slots',
        explain: 'Let customers pick an exact collection window.',
        consequence: 'Requires slot capacity limits.',
      },
      {
        label: 'Pre-order for specific days only',
        explain: 'Collect orders on set bake or dispatch days.',
        consequence: 'Displays clear calendar pickup dates.',
      },
    ],
  },
];

const BOOKING_BRANCH: QuestionTemplate[] = [
  {
    topic: 'booking-flow',
    title: 'Booking flow',
    category: 'feature',
    importance: 'blocker',
    prompt: 'How should visitors book an appointment or stay?',
    why: 'Decides whether live calendar sync or a simple request form is needed.',
    risk: 'Building a request form when you expected instant confirmed slots causes extra manual work.',
    select: 'one',
    dependsOn: [],
    options: [
      {
        label: 'Instant live calendar booking',
        explain: 'Visitors see open times and confirm immediately.',
        consequence: 'Requires calendar sync or booking tool setup.',
      },
      {
        label: 'Booking request confirmed by staff',
        explain: 'Visitors pick preferred dates and your team approves.',
        consequence: 'Simpler build with manual double-check before confirming.',
      },
      {
        label: 'Embed an existing booking tool',
        explain: 'Use the scheduling software you already run.',
        consequence: 'Fast launch with no duplicate calendar.',
      },
    ],
  },
  {
    topic: 'booking-confirmation',
    title: 'Booking confirmation & reminders',
    category: 'operations',
    importance: 'important',
    prompt: 'How should bookings be confirmed with visitors?',
    why: 'Clear confirmations and reminders significantly reduce no-shows.',
    risk: 'Silent bookings leave visitors unsure if their time is actually reserved.',
    select: 'one',
    dependsOn: ['booking-flow'],
    options: [
      {
        label: 'Instant email confirmation',
        explain: 'Send summary details immediately after booking.',
        consequence: 'Requires automated email templates.',
      },
      {
        label: 'Email plus WhatsApp or SMS reminder',
        explain: 'Send a reminder shortly before the scheduled time.',
        consequence: 'Reduces no-shows and adds messaging setup.',
      },
      {
        label: 'Manual phone or email follow-up',
        explain: 'Your team confirms personally within one business day.',
        consequence: 'No extra messaging integration needed.',
      },
    ],
  },
];

const LISTINGS_BRANCH: QuestionTemplate[] = [
  {
    topic: 'listing-search-filters',
    title: 'Property listing filters',
    category: 'feature',
    importance: 'blocker',
    prompt: 'How should visitors browse and filter listings?',
    why: 'Determines the structure of your listing database and search page.',
    risk: 'Hardcoding listings without filters makes large catalogs hard to browse on mobile.',
    select: 'many',
    dependsOn: [],
    options: [
      {
        label: 'Location or neighbourhood',
        explain: 'Filter properties by area or city.',
        consequence: 'Adds location tags on every listing.',
      },
      {
        label: 'Price range',
        explain: 'Let visitors filter by minimum and maximum budget.',
        consequence: 'Stores structured numeric prices.',
      },
      {
        label: 'Property type and size',
        explain: 'Filter by bedrooms, unit type, or square footage.',
        consequence: 'Adds consistent specification fields.',
      },
    ],
  },
  {
    topic: 'listing-updates',
    title: 'Listing updates workflow',
    category: 'operations',
    importance: 'important',
    prompt: 'How will new or sold listings be updated?',
    why: 'Stale listings quickly erode visitor trust.',
    risk: 'Building static pages when listings change weekly creates constant update bottlenecks.',
    select: 'one',
    dependsOn: ['listing-search-filters'],
    options: [
      {
        label: 'Simple admin dashboard for staff',
        explain: 'Your team adds, edits, and archives listings directly.',
        consequence: 'Includes a lightweight listing manager.',
      },
      {
        label: 'Sync from existing CRM or feed',
        explain: 'Pull listings automatically from your current software.',
        consequence: 'Requires API or feed credentials during setup.',
      },
      {
        label: 'Occasional developer updates',
        explain: 'Inventory changes slowly enough to update manually.',
        consequence: 'Keeps the site simpler with no admin screen.',
      },
    ],
  },
];

const ENROLMENT_BRANCH: QuestionTemplate[] = [
  {
    topic: 'enrolment-flow',
    title: 'Enrolment process',
    category: 'feature',
    importance: 'blocker',
    prompt: 'How should students or learners enrol in courses or classes?',
    why: 'Determines whether payments, seat limits, or applications are needed.',
    risk: 'Building open sign-up when you screen applicants manually creates invalid enrolments.',
    select: 'one',
    dependsOn: [],
    options: [
      {
        label: 'Direct online enrolment',
        explain: 'Learners pick a course and register right away.',
        consequence: 'Adds registration confirmation and seat tracking.',
      },
      {
        label: 'Application or enquiry first',
        explain: 'Prospective students submit interest for review.',
        consequence: 'Keeps enrolment manual until approved.',
      },
      {
        label: 'External learning platform link',
        explain: 'Send learners to an existing LMS or registration tool.',
        consequence: 'Fast launch with no duplicate student accounts.',
      },
    ],
  },
  {
    topic: 'course-access',
    title: 'Course delivery & access',
    category: 'operations',
    importance: 'important',
    prompt: 'Where do learners access lessons after enrolling?',
    why: 'Clarifies whether the website only markets courses or hosts them too.',
    risk: 'Assuming the site hosts gated video lessons dramatically expands scope if you only needed sign-ups.',
    select: 'one',
    dependsOn: ['enrolment-flow'],
    options: [
      {
        label: 'In-person or live online sessions',
        explain: 'Website handles schedules and sign-ups only.',
        consequence: 'No member login or video hosting required.',
      },
      {
        label: 'Hosted on an external course platform',
        explain: 'Students log in elsewhere after registering.',
        consequence: 'Links cleanly from confirmation emails.',
      },
      {
        label: 'Simple gated resource library',
        explain: 'Registered learners access downloads or videos on-site.',
        consequence: 'Adds basic member login and access control.',
      },
    ],
  },
];

const MEMBERSHIPS_BRANCH: QuestionTemplate[] = [
  {
    topic: 'membership-tiers',
    title: 'Membership plans and tiers',
    category: 'feature',
    importance: 'blocker',
    prompt: 'How should memberships or plans be presented and joined?',
    why: 'Shapes pricing pages, trial offers, and sign-up steps.',
    risk: 'Leaving membership structure unclear can lead to building full recurring billing when you only wanted trial enquiries.',
    select: 'one',
    dependsOn: [],
    options: [
      {
        label: 'Compare tiers with online sign-up',
        explain: 'Show plan options and let members join directly.',
        consequence: 'Requires plan definitions and recurring billing link.',
      },
      {
        label: 'Book a free trial or intro visit first',
        explain: 'Visitors try once before joining in person.',
        consequence: 'Focuses conversion on trial booking forms.',
      },
      {
        label: 'Link to existing studio software',
        explain: 'Direct join buttons to your current membership app.',
        consequence: 'Avoids rebuilding class schedules or billing.',
      },
    ],
  },
  {
    topic: 'member-billing',
    title: 'Member billing approach',
    category: 'payment',
    importance: 'important',
    prompt: 'How will membership fees be collected?',
    why: 'Determines whether recurring billing setup is inside website scope.',
    risk: 'Building payment pages twice—on the site and inside studio software—adds unnecessary maintenance.',
    select: 'one',
    dependsOn: ['membership-tiers'],
    options: [
      {
        label: 'Handled in person or existing software',
        explain: 'Website focuses on plans, timetable, and trials.',
        consequence: 'No payment gateway required on the website.',
      },
      {
        label: 'Recurring online subscription',
        explain: 'Members pay monthly or annually through the site.',
        consequence: 'Adds subscription checkout and cancellation terms.',
      },
      {
        label: 'One-time passes or class packs',
        explain: 'Sell drop-ins or fixed bundles without auto-renewal.',
        consequence: 'Simpler checkout than recurring subscriptions.',
      },
    ],
  },
];

const ENQUIRIES_BRANCH: QuestionTemplate[] = [
  {
    topic: 'enquiry-fields',
    title: 'Enquiry form details',
    category: 'feature',
    importance: 'blocker',
    prompt: 'What details should prospective clients send in an enquiry?',
    why: 'Good intake fields help qualify leads without scaring visitors away.',
    risk: 'Asking too little causes slow back-and-forth; asking too much reduces submissions.',
    select: 'many',
    dependsOn: [],
    options: [
      {
        label: 'Name, email, and project summary',
        explain: 'Short essential fields for quick replies.',
        consequence: 'Keeps the form fast and mobile-friendly.',
      },
      {
        label: 'Service type and target date',
        explain: 'Helps check availability right away.',
        consequence: 'Adds structured selectors to the form.',
      },
      {
        label: 'Budget range or company name',
        explain: 'Helps prioritize business or event enquiries.',
        consequence: 'Filters fit before scheduling calls.',
      },
    ],
  },
  {
    topic: 'enquiry-routing',
    title: 'Where enquiries go',
    category: 'operations',
    importance: 'important',
    prompt: 'Where should submitted enquiries be delivered?',
    why: 'Ensures leads reach the right person immediately without getting lost.',
    risk: 'Unrouted form submissions can sit unseen in a generic inbox.',
    select: 'one',
    dependsOn: ['enquiry-fields'],
    options: [
      {
        label: 'Direct to team email inbox',
        explain: 'Send every submission cleanly by email.',
        consequence: 'Simple and reliable with spam protection.',
      },
      {
        label: 'CRM or shared spreadsheet',
        explain: 'Log enquiries automatically for follow-up tracking.',
        consequence: 'Requires webhook or integration setup.',
      },
      {
        label: 'Email plus WhatsApp notification',
        explain: 'Alert staff quickly for time-sensitive enquiries.',
        consequence: 'Adds fast notification routing.',
      },
    ],
  },
];

type BranchKind =
  | 'ordering'
  | 'booking'
  | 'listings'
  | 'enrolment'
  | 'memberships'
  | 'enquiries';

const SITE_TYPE_PATTERNS: Array<{ type: SiteType; pattern: RegExp }> = [
  { type: 'healthcare', pattern: /\b(clinic|dental|dentist|doctor|medical|therapy|physio|patient|health|hospital|vet)\b/i },
  { type: 'restaurant', pattern: /\b(restaurant|cafe|bakery|bistro|catering|menu|dining|coffee|pizzeria|food|kitchen)\b/i },
  { type: 'fitness', pattern: /\b(gym|fitness|yoga|pilates|studio|trainer|workout|membership|crossfit)\b/i },
  { type: 'travel', pattern: /\b(hotel|resort|travel|tour|vacation|retreat|cabin|stay|lodge|villa)\b/i },
  { type: 'portfolio', pattern: /\b(portfolio|photographer|photography|wedding|designer|artist|architect|creative|showcase)\b/i },
  { type: 'ecommerce', pattern: /\b(shop|store|ecommerce|e-commerce|products|sell online|catalog|merch|cart|checkout)\b/i },
  { type: 'realestate', pattern: /\b(real estate|realtor|property|properties|homes|apartments|listings|broker)\b/i },
  { type: 'education', pattern: /\b(school|course|academy|tutor|learning|university|training|class|workshop|cohort|enrol)\b/i },
  { type: 'events', pattern: /\b(event|conference|festival|summit|meetup|tickets|venue|gala|webinar)\b/i },
  { type: 'business', pattern: /\b(agency|consulting|firm|law|accounting|b2b|company|services|saas|startup)\b/i },
];

const NON_WEBSITE_PATTERN =
  /\b(mobile app|ios app|android app|native app|desktop app|video game|logo only|flyer|brochure print|powerpoint|pitch deck|business card)\b/i;

export function inferSiteType(text: string): SiteType {
  for (const { type, pattern } of SITE_TYPE_PATTERNS) {
    if (pattern.test(text)) return type;
  }
  return 'other';
}

function detectBranches(siteType: SiteType, text: string): BranchKind[] {
  const branches: BranchKind[] = [];
  if (
    siteType === 'restaurant' ||
    siteType === 'ecommerce' ||
    /\b(order|ordering|cart|checkout|delivery|pickup|whatsapp order)\b/i.test(text)
  ) {
    branches.push('ordering');
  } else if (
    siteType === 'healthcare' ||
    siteType === 'travel' ||
    /\b(book|booking|appointment|reservation|consultation)\b/i.test(text)
  ) {
    branches.push('booking');
  } else if (
    siteType === 'realestate' ||
    /\b(listing|listings|property|properties|apartment|homes for sale)\b/i.test(text)
  ) {
    branches.push('listings');
  } else if (
    siteType === 'education' ||
    (siteType !== 'fitness' && /\b(enrol|enroll|course|cohort|academy|workshop|class)\b/i.test(text))
  ) {
    branches.push('enrolment');
  } else if (
    siteType === 'fitness' ||
    /\b(membership|memberships|gym|subscription|pass)\b/i.test(text)
  ) {
    branches.push('memberships');
  } else if (
    siteType === 'portfolio' ||
    siteType === 'business' ||
    siteType === 'events' ||
    /\b(enquir|inquir|quote|lead|contact form|rsvp|tickets)\b/i.test(text)
  ) {
    branches.push('enquiries');
  }
  return branches;
}

function getOrderingSubBranch(reqMap: Map<string, Requirement>): QuestionTemplate[] {
  const ord = reqMap.get('ordering-method');
  if (!ord || ord.status !== 'confirmed' || !ord.value) return [];
  const val = ord.value.toLowerCase();
  if (val.includes('cart') || val.includes('checkout') || val.includes('online')) {
    return ORDERING_CART_BRANCH;
  }
  if (val.includes('whatsapp')) {
    return ORDERING_WHATSAPP_BRANCH;
  }
  if (val.includes('phone') || val.includes('call')) {
    return ORDERING_PHONE_BRANCH;
  }
  if (val.includes('pickup') || val.includes('collection')) {
    return ORDERING_PICKUP_BRANCH;
  }
  return [];
}

function buildQuestionPool(
  siteType: SiteType,
  combinedClientText: string,
  reqMap: Map<string, Requirement>
): QuestionTemplate[] {
  const branches = detectBranches(siteType, combinedClientText);
  const pool: QuestionTemplate[] = [];
  const seen = new Set<string>();

  const push = (q: QuestionTemplate) => {
    if (!seen.has(q.topic)) {
      seen.add(q.topic);
      pool.push(q);
    }
  };

  for (const branch of branches) {
    if (branch === 'ordering') {
      push(ORDERING_ROOT);
      for (const sub of getOrderingSubBranch(reqMap)) push(sub);
    } else if (branch === 'booking') {
      for (const q of BOOKING_BRANCH) push(q);
    } else if (branch === 'listings') {
      for (const q of LISTINGS_BRANCH) push(q);
    } else if (branch === 'enrolment') {
      for (const q of ENROLMENT_BRANCH) push(q);
    } else if (branch === 'memberships') {
      for (const q of MEMBERSHIPS_BRANCH) push(q);
    } else if (branch === 'enquiries') {
      for (const q of ENQUIRIES_BRANCH) push(q);
    }
  }

  for (const q of GENERAL_QUESTIONS) {
    // Skip generic `main-action` if a domain branch already captures it
    if (q.topic === 'main-action' && branches.length > 0) continue;
    push(q);
  }

  return pool;
}

function buildProjectTitle(text: string, siteType: SiteType): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  const words = clean
    .replace(/^(?:hi|hello|hey)\b[!,. ]*/i, '')
    .replace(/^(?:(?:i|we)\s+)?(?:need|want|would like|build|create|make|looking for)\s+(?:(?:a|an|the)\s+)?/i, '')
    .split(/[,.!?;:]|\s(?:with|where|showing|that|which|for|and)\s/i)[0]
    .replace(/\s+(?:quickly|asap|urgently|soon)$/i, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 6);
  if (words.length >= 2) {
    const joined = words.join(' ').replace(/[.,!?]+$/, '');
    return joined.charAt(0).toUpperCase() + joined.slice(1);
  }
  const fallbackNames: Record<SiteType, string> = {
    ecommerce: 'Online Store Website',
    restaurant: 'Food & Ordering Website',
    healthcare: 'Clinic Appointment Website',
    education: 'Learning Platform Website',
    portfolio: 'Portfolio Website',
    realestate: 'Property Listing Website',
    fitness: 'Fitness Club Website',
    travel: 'Hospitality Website',
    business: 'Business Website',
    events: 'Event Website',
    other: 'Website Project',
  };
  return fallbackNames[siteType];
}

function extractEvidence(project: Project): ProposalFoundItem[] {
  const found: ProposalFoundItem[] = [];
  const lastClient = [...project.messages]
    .reverse()
    .find((m) => m.role === 'client');
  if (!lastClient) return found;

  const text = lastClient.text;
  const existingTopics = new Set(project.requirements.map((r) => r.topic));

  const patterns: Array<{
    regex: RegExp;
    topic: string;
    title: string;
    category: Category;
    status: 'confirmed' | 'unclear';
    dependsOn: string[];
  }> = [
    {
      regex: /(online\s+(?:ordering|booking|appointments?|checkout|shop|payments?|memberships?|reservations?))/i,
      topic: 'primary-goal',
      title: 'Primary website goal',
      category: 'goal',
      status: 'unclear',
      dependsOn: [],
    },
    {
      regex: /(portfolio|showcase|gallery)/i,
      topic: 'primary-goal',
      title: 'Primary website goal',
      category: 'goal',
      status: 'confirmed',
      dependsOn: [],
    },
    {
      regex: /(whatsapp\s+order(?:ing|s)?|phone\s+order(?:ing|s)?|cart\s+and\s+(?:online\s+)?checkout|ordering\s+(?:to|via|by|over|on)\s+(?:phone|whatsapp|online\s+cart|cart|in[- ]store\s+pickup|pickup)|(?:change|switch)\s+(?:it\s+|orders?\s+|ordering\s+)?to\s+(?:phone|whatsapp|online\s+cart|cart|in[- ]store\s+pickup|pickup)|order\s+(?:by|via|over|on)\s+(?:phone|whatsapp))/i,
      topic: 'ordering-method',
      title: 'Ordering method',
      category: 'feature',
      status: 'confirmed',
      dependsOn: [],
    },
    {
      regex: /(no\s+online\s+payments?|cash\s+only|pay\s+by\s+upi|upi\s+at\s+checkout)/i,
      topic: 'payment-method',
      title: 'Payment method',
      category: 'payment',
      status: 'confirmed',
      dependsOn: [],
    },
    {
      regex: /(in\s+\d+\s+(?:days?|weeks?|months?)|within\s+\d+\s+(?:days?|weeks?|months?)|by\s+[A-Z][a-z]+|next month)/i,
      topic: 'launch-timeline',
      title: 'Target launch timeline',
      category: 'timeline',
      status: 'confirmed',
      dependsOn: [],
    },
    // Words like these mean something different to everyone, so they stay unclear until someone asks.
    {
      regex: /\b(quickly|asap|urgent(?:ly)?|soon|right away)\b/i,
      topic: 'launch-timeline',
      title: 'Target launch timeline',
      category: 'timeline',
      status: 'unclear',
      dependsOn: [],
    },
    {
      regex: /\b(modern|minimal|clean|bold|warm|classic|simple|professional|premium)\b/i,
      topic: 'design-direction',
      title: 'Visual style direction',
      category: 'design',
      status: 'unclear',
      dependsOn: [],
    },
    {
      regex: /\b(menu|pickup scheduling|curated galleries|(?:e|i)nquiry form|class schedules|trainers|view services|mobile[- ]first|contact form|newsletter|blog|faq|pricing page|testimonials|dark mode|live chat|loyalty program)\b/i,
      topic: 'requested-feature',
      title: 'Requested feature',
      category: 'feature',
      status: 'confirmed',
      dependsOn: [],
    },
  ];

  const usedTopics = new Set<string>();
  const existingPayment = project.requirements.find((r) => r.topic === 'payment-method');

  // Detect explicit online payment + no online payment contradiction in client text
  const posPayMatch = text.match(
    /\b(?:pay\s+online|members?\s+pay\s+online|take\s+online\s+payments?|accept\s+online\s+payments?|online\s+payments?|upi\s+at\s+checkout|pay\s+by\s+upi)\b/i
  );
  const negPayMatch = text.match(
    /\b(?:no\s+online\s+payments?|do\s+not\s+want\s+(?:any\s+)?online\s+payments?|don't\s+want\s+(?:any\s+)?online\s+payments?|without\s+online\s+payments?|never\s+(?:take|accept|allow)\s+online\s+payments?|cash\s+only)\b/i
  );

  // Check that positive match isn't actually part of the negative match
  const posIndex = posPayMatch?.index ?? -1;
  const negIndex = negPayMatch?.index ?? -1;
  const posIsInsideNeg =
    posPayMatch &&
    negPayMatch &&
    posIndex >= negIndex &&
    posIndex < negIndex + negPayMatch[0].length;

  const hasPositiveAndNegativePayment = Boolean(
    posPayMatch && negPayMatch && !posIsInsideNeg
  );

  if (hasPositiveAndNegativePayment && posPayMatch && negPayMatch) {
    const posQuote = posPayMatch[0].trim();
    const negQuote = negPayMatch[0].trim();
    if (
      quoteExistsInClientMessages(posQuote, project.messages) &&
      quoteExistsInClientMessages(negQuote, project.messages)
    ) {
      usedTopics.add('payment-method');
      found.push({
        topic: 'payment-method',
        title: 'Payment method',
        value: posQuote,
        category: 'payment',
        status: 'confirmed',
        quote: posQuote,
        dependsOn: [],
      });
      found.push({
        topic: 'payment-method',
        title: 'Payment method',
        value: negQuote,
        category: 'payment',
        status: 'confirmed',
        quote: negQuote,
        dependsOn: [],
      });
    }
  } else if (negPayMatch) {
    const negQuote = negPayMatch[0].trim();
    if (quoteExistsInClientMessages(negQuote, project.messages)) {
      usedTopics.add('payment-method');
      found.push({
        topic: 'payment-method',
        title: 'Payment method',
        value: negQuote,
        category: 'payment',
        status: 'confirmed',
        quote: negQuote,
        dependsOn: [],
      });
    }
  } else if (posPayMatch) {
    const posQuote = posPayMatch[0].trim();
    if (
      quoteExistsInClientMessages(posQuote, project.messages) &&
      (!existingPayment || existingPayment.value?.toLowerCase() !== posQuote.toLowerCase())
    ) {
      usedTopics.add('payment-method');
      found.push({
        topic: 'payment-method',
        title: 'Payment method',
        value: posQuote,
        category: 'payment',
        status: 'confirmed',
        quote: posQuote,
        dependsOn: [],
      });
    }
  }

  // Detect short timeline against large scope -> mark launch-timeline as unclear (NOT confirmed)
  const shortTimelineMatch = text.match(
    /\b(?:next\s+week|in\s+1\s+week|in\s+a\s+week|within\s+\d\s+days?|in\s+\d\s+days?|tomorrow|asap|urgent)\b/i
  );
  const scopeMatches = text.match(
    /\b(?:app|mobile\s+app|classes|shop|store|ecommerce|trainer\s+booking|booking|memberships?|payments?|portal|marketplace|dashboard|crm)\b/gi
  );
  const uniqueScopeCount = new Set(
    (scopeMatches ?? []).map((s) => s.toLowerCase())
  ).size;
  if (shortTimelineMatch && uniqueScopeCount >= 3) {
    const tlQuote = shortTimelineMatch[0].trim();
    if (quoteExistsInClientMessages(tlQuote, project.messages)) {
      usedTopics.add('launch-timeline');
      found.push({
        topic: 'launch-timeline',
        title: 'Target launch timeline',
        value: `${tlQuote} (short timeline vs large scope: ${uniqueScopeCount} major features requested)`,
        category: 'timeline',
        status: 'unclear',
        quote: tlQuote,
        dependsOn: [],
      });
    }
  }

  for (const p of patterns) {
    if (p.topic === 'requested-feature') {
      // Answers to our own questions are not new feature requests.
      if (lastClient.cardId) continue;
      const globalRegex = new RegExp(p.regex.source, `${p.regex.flags.replace('g', '')}g`);
      for (const match of text.matchAll(globalRegex)) {
        const quote = match[0].trim();
        const topic = toKebabTopic(quote);
        if (usedTopics.has(topic)) continue;
        if (!quoteExistsInClientMessages(quote, project.messages)) continue;
        const existing = project.requirements.find((r) => r.topic === topic);
        if (existing && existing.status === 'confirmed') continue;
        if (existing && existing.status !== 'confirmed' && existingTopics.has(topic)) continue;
        usedTopics.add(topic);
        found.push({
          topic,
          title: quote.charAt(0).toUpperCase() + quote.slice(1),
          value: quote,
          category: p.category,
          status: p.status,
          quote,
          dependsOn: p.dependsOn,
        });
      }
      continue;
    }

    const match = text.match(p.regex);
    if (!match) continue;
    const quote = match[0].trim();
    const matchIdx = match.index ?? 0;

    // Skip negated primary-goal matches like "online payments" inside "no online payments"
    if (p.topic === 'primary-goal') {
      const before = text.slice(Math.max(0, matchIdx - 30), matchIdx);
      if (/\b(?:no|not|don't|do\s+not|without|never|avoid)\b/i.test(before)) {
        continue;
      }
    }

    const topic = p.topic;

    if (usedTopics.has(topic)) continue;
    if (!quoteExistsInClientMessages(quote, project.messages)) continue;

    // Allow conflicting confirmed value through so code detects the conflict!
    const existing = project.requirements.find((r) => r.topic === topic);
    if (existing && existing.status === 'confirmed' && existing.value?.toLowerCase() === quote.toLowerCase()) {
      continue;
    }
    if (existing && existing.status !== 'confirmed' && existingTopics.has(topic)) {
      continue;
    }
    // A vague word never reopens a decision the client already settled.
    if (existing && p.status === 'unclear') continue;

    usedTopics.add(topic);
    found.push({
      topic,
      title: p.title,
      value: quote,
      category: p.category,
      status: p.status,
      quote,
      dependsOn: p.dependsOn,
    });
  }

  return found;
}

function buildGenericUnclearCard(req: Requirement): QuestionTemplate {
  return {
    topic: req.topic,
    title: req.title,
    category: req.category,
    importance: req.importance,
    prompt: `Could you clarify what you have in mind for ${req.title.toLowerCase()}?`,
    why: req.value
      ? `You mentioned "${req.value}", which can be built in a few different ways.`
      : 'Clarifying this detail avoids guesswork during design and build.',
    risk: `Without confirming what "${req.title.toLowerCase()}" means specifically, the build may miss your expectations.`,
    select: 'one',
    dependsOn: req.dependsOn,
    options: [
      {
        label: 'Keep it simple for launch',
        explain: 'Start with a straightforward version that covers the basics.',
        consequence: 'Faster launch with fewer edge cases.',
      },
      {
        label: 'Include full self-service workflow',
        explain: 'Visitors complete the entire process directly on the website.',
        consequence: 'Adds setup, testing, and clear status messages.',
      },
      {
        label: 'Use an existing third-party tool',
        explain: 'Connect or link to a platform you already use.',
        consequence: 'Avoids rebuilding existing workflows from scratch.',
      },
    ],
  };
}

/**
 * Pure, deterministic rule-based fallback engine (Basic mode).
 * Produces a contract-valid AgentProposal with branching sets, verbatim quotes,
 * strict priority ordering, and guaranteed finish without any network.
 */
export function runFallbackEngine(project: Project): AgentProposal {
  const clientMessages = project.messages.filter((m) => m.role === 'client');
  const combinedClientText = clientMessages.map((m) => m.text).join(' ');
  const latestText = clientMessages[clientMessages.length - 1]?.text ?? '';

  const siteType =
    project.siteType !== 'other'
      ? project.siteType
      : inferSiteType(combinedClientText);

  const projectTitle =
    project.title && project.title !== 'Untitled Website Brief'
      ? project.title
      : buildProjectTitle(clientMessages[0]?.text ?? '', siteType);

  const looksNonWebsite =
    NON_WEBSITE_PATTERN.test(latestText) &&
    !/\b(website|web site|site|web page|webpage|landing page)\b/i.test(
      latestText
    );

  const found = extractEvidence(project);
  const reqMap = new Map<string, Requirement>();
  for (const r of project.requirements) {
    reqMap.set(r.topic, r);
  }
  for (const f of found) {
    const existing = reqMap.get(f.topic);
    if (existing?.status === 'confirmed' || existing?.status === 'rejected') {
      continue;
    }
    reqMap.set(f.topic, {
      id: existing?.id ?? `tmp_${f.topic}`,
      topic: f.topic,
      title: f.title,
      value: f.value,
      category: f.category,
      status: f.status,
      importance: existing?.importance ?? 'important',
      source: { kind: 'client_quote', quote: f.quote, messageId: 'tmp' },
      dependsOn: f.dependsOn,
      scope: existing?.scope ?? 'original',
      turn: project.revision,
    });
  }

  const pool = buildQuestionPool(siteType, combinedClientText, reqMap);
  const templateByTopic = new Map(pool.map((q) => [q.topic, q]));
  const rejectedSet = new Set(project.rejectedTopics.map(toKebabTopic));

  // Build active missing gaps list from pool (preserving known topics only for dependsOn)
  const poolTopicSet = new Set([
    ...pool.map((q) => q.topic),
    ...Array.from(reqMap.keys()),
  ]);

  const gaps: ProposalGapItem[] = [];
  for (const q of pool) {
    if (rejectedSet.has(q.topic)) continue;
    const existing = reqMap.get(q.topic);
    if (!existing || existing.status === 'missing') {
      gaps.push({
        topic: q.topic,
        title: q.title,
        category: q.category,
        importance: q.importance,
        dependsOn: q.dependsOn.filter(
          (d) => poolTopicSet.has(d) && d !== q.topic
        ),
      });
    }
  }

  // Merge missing gaps into simulated project
  const simulatedReqs: Requirement[] = [];
  for (const r of reqMap.values()) {
    if (r.status !== 'missing') simulatedReqs.push(r);
  }
  for (const g of gaps) {
    if (!simulatedReqs.some((r) => r.topic === g.topic)) {
      simulatedReqs.push({
        id: `tmp_gap_${g.topic}`,
        topic: g.topic,
        title: g.title,
        value: null,
        category: g.category,
        status: 'missing',
        importance: g.importance,
        source: { kind: 'none', quote: null, messageId: null },
        dependsOn: g.dependsOn,
        scope: 'original',
        turn: project.revision,
      });
    }
  }

  const simulatedProject: Project = {
    ...project,
    requirements: simulatedReqs,
  };
  const progress = computeProgress(simulatedProject);

  // 1. Open conflict ALWAYS wins
  const openConflict = project.conflicts.find((c) => c.status === 'open');
  if (openConflict) {
    return {
      projectTitle,
      siteType,
      reply:
        'There is an open conflict between two requirements. Let us resolve that first before moving on.',
      found,
      gaps,
      conflicts: [],
      move: 'resolve_conflict',
      moveReason:
        'Open conflict takes highest priority before asking new questions or finishing.',
      card: emptyProposalCard(),
    };
  }

  // Detect same-topic conflict within the SAME message OR against an existing confirmed value
  const seenFoundByTopic = new Map<string, ProposalFoundItem>();
  let foundConflict: { topic: string; title: string; valueA: string; valueB: string } | null = null;
  for (const f of found) {
    const prior = seenFoundByTopic.get(f.topic);
    if (prior && prior.value.toLowerCase() !== f.value.toLowerCase()) {
      foundConflict = {
        topic: f.topic,
        title: f.title,
        valueA: prior.value,
        valueB: f.value,
      };
      break;
    }
    seenFoundByTopic.set(f.topic, f);

    const existing = project.requirements.find((r) => r.topic === f.topic);
    if (
      existing &&
      existing.status === 'confirmed' &&
      existing.value &&
      existing.value.toLowerCase() !== f.value.toLowerCase()
    ) {
      foundConflict = {
        topic: f.topic,
        title: f.title,
        valueA: existing.value,
        valueB: f.value,
      };
      break;
    }
  }
  if (foundConflict) {
    return {
      projectTitle,
      siteType,
      reply: `Your message contains conflicting statements for ${foundConflict.title.toLowerCase()} ("${foundConflict.valueA}" vs "${foundConflict.valueB}"). Let us resolve that first.`,
      found,
      gaps,
      conflicts: [
        {
          topicA: foundConflict.topic,
          topicB: foundConflict.topic,
          explanation: `Conflicting statements for ${foundConflict.title.toLowerCase()}: "${foundConflict.valueA}" vs "${foundConflict.valueB}".`,
        },
      ],
      move: 'resolve_conflict',
      moveReason: `Conflicting confirmed value detected for "${foundConflict.topic}".`,
      card: emptyProposalCard(),
    };
  }

  // 2. Forced finish at MAX_QUESTIONS
  if (progress.forcedFinish) {
    return {
      projectTitle,
      siteType,
      reply:
        'We have reached the 12-question limit. I have prepared your draft brief and marked any remaining items as To be confirmed.',
      found,
      gaps,
      conflicts: [],
      move: 'finish',
      moveReason: 'Reached the 12-question limit.',
      card: emptyProposalCard(),
    };
  }

  const generalTopics = new Set(GENERAL_QUESTIONS.map((q) => q.topic));
  const openCardTopics = new Set(
    project.cards.filter((c) => c.status === 'open').map((c) => c.topic)
  );
  const notCurrentlyOpen = (r: Requirement) => !openCardTopics.has(r.topic);

  // Strictly prioritize open items:
  // domain blocker -> generic blocker -> unclear_item -> important_gap
  // (tie-break: most dependents)
  const sortByDeps = (list: Requirement[]) =>
    [...list].sort(
      (a, b) =>
        countDependents(simulatedReqs, b.topic) -
        countDependents(simulatedReqs, a.topic)
    );

  const blockers = [...simulatedReqs.filter(
    (r) =>
      r.status === 'missing' &&
      r.importance === 'blocker' &&
      notCurrentlyOpen(r)
  )].sort((a, b) => {
    const aDomain = generalTopics.has(a.topic) ? 1 : 0;
    const bDomain = generalTopics.has(b.topic) ? 1 : 0;
    if (aDomain !== bDomain) return aDomain - bDomain;
    return (
      countDependents(simulatedReqs, b.topic) -
      countDependents(simulatedReqs, a.topic)
    );
  });
  const unclears = sortByDeps(
    simulatedReqs.filter((r) => r.status === 'unclear' && notCurrentlyOpen(r))
  );
  const importants = sortByDeps(
    simulatedReqs.filter(
      (r) =>
        r.status === 'missing' &&
        r.importance === 'important' &&
        notCurrentlyOpen(r)
    )
  );

  const nextReq = blockers[0] ?? unclears[0] ?? importants[0] ?? null;

  // Keep total fallback questions tight and predictable (finish when no blocker/unclear/important remains)
  if (nextReq) {
    const template =
      templateByTopic.get(nextReq.topic) ?? buildGenericUnclearCard(nextReq);
    const reasonLevel = blockers.length
      ? 'blocker'
      : unclears.length
      ? 'unclear'
      : 'important';
    const reply = looksNonWebsite
      ? 'Clarion covers website projects only. If you need a website too, start here.'
      : found.length > 0
      ? `Captured ${found.length} detail${
          found.length === 1 ? '' : 's'
        } from your message. Next, let us confirm ${template.title.toLowerCase()}.`
      : `Next, let us confirm ${template.title.toLowerCase()} so the brief stays concrete.`;

    return {
      projectTitle,
      siteType,
      reply,
      found,
      gaps,
      conflicts: [],
      move: 'ask',
      moveReason: `Prioritised ${reasonLevel} decision "${template.topic}".`,
      card: {
        topic: template.topic,
        title: template.title,
        category: template.category,
        prompt: template.prompt,
        why: template.why,
        risk: template.risk,
        select: template.select,
        options: template.options,
        dependsOn: template.dependsOn.filter(
          (d) => poolTopicSet.has(d) && d !== template.topic
        ),
      },
    };
  }

  // 3. Finish once canFinish is true and only nice gaps remain
  if (canFinish(simulatedProject)) {
    const asked = countQuestionsAsked(project.cards);
    return {
      projectTitle,
      siteType,
      reply:
        'Your core decisions are settled or listed as To be confirmed. The brief is ready for human review and approval.',
      found,
      gaps,
      conflicts: [],
      move: 'finish',
      moveReason: `All required and important decisions are settled after ${asked} question(s).`,
      card: emptyProposalCard(),
    };
  }

  // Safety net: pick first remaining template if a required category is still open
  const fallbackQ = pool.find(
    (q) => !rejectedSet.has(q.topic) && !reqMap.has(q.topic)
  ) ?? GENERAL_QUESTIONS[0];

  return {
    projectTitle,
    siteType,
    reply: `Let us confirm ${fallbackQ.title.toLowerCase()} before finishing the brief.`,
    found,
    gaps,
    conflicts: [],
    move: 'ask',
    moveReason: `Closing required category for "${fallbackQ.topic}".`,
    card: {
      topic: fallbackQ.topic,
      title: fallbackQ.title,
      category: fallbackQ.category,
      prompt: fallbackQ.prompt,
      why: fallbackQ.why,
      risk: fallbackQ.risk,
      select: fallbackQ.select,
      options: fallbackQ.options,
      dependsOn: fallbackQ.dependsOn.filter(
        (d) => poolTopicSet.has(d) && d !== fallbackQ.topic
      ),
    },
  };
}
