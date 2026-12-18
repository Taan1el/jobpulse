export type SignalCategory = string
export type SignalSortOption = 'score' | 'mentions' | 'alphabetical'

export type WorkSignal = {
  id: number
  name: string
  category: SignalCategory
  mentions: number
  evidence: string
  // What to do about it. May be empty; the build order then falls back to the name.
  nextStep: string
  // Optional columns from a CSV file: where it came from, the date of the
  // latest mention (YYYY-MM-DD) and a weight that overrides the category's.
  source?: string
  date?: string
  weight?: number
}

export type CategoryWeight = {
  name: SignalCategory
  weight: number
}

export type ScoringSettings = {
  categories: CategoryWeight[]
  // Days after which a mention counts half as much. null turns recency off.
  halfLifeDays: number | null
}

export type ProjectTask = {
  id: number
  title: string
  requirement: string
  status: 'Next' | 'In progress' | 'Done'
  // Set when the task was queued from a signal.
  signalId?: number
}

export type Relevance = 'High' | 'Medium' | 'Low'

export type ReferenceProfile = {
  id: number
  source: string
  context: string
  relevance: Relevance
  requirements: string[]
  projectMove: string
}

export type SignalDeskState = {
  signals: WorkSignal[]
  tasks: ProjectTask[]
  scoring: ScoringSettings
}

// The categories a saved file may use when it predates user-defined categories.
export const legacyCategories: CategoryWeight[] = [
  { name: 'Frontend', weight: 1 },
  { name: 'Backend', weight: 1 },
  { name: 'Product', weight: 1 },
  { name: 'Quality', weight: 1 },
]

// What an empty workspace starts with. Categories are meant to be edited.
export const workspaceCategories: CategoryWeight[] = [
  { name: 'Topic', weight: 1 },
  { name: 'Request', weight: 1 },
  { name: 'Issue', weight: 1 },
  { name: 'Idea', weight: 1 },
]

export const initialSignals: WorkSignal[] = [
  {
    id: 1,
    name: 'React + TypeScript',
    category: 'Frontend',
    mentions: 9,
    evidence: 'Recent project reviews repeatedly highlight typed React interfaces.',
    nextStep: 'Build an interactive dashboard with typed components and state.',
  },
  {
    id: 2,
    name: 'REST integration',
    category: 'Backend',
    mentions: 7,
    evidence: 'Integration-heavy web apps need clear REST loading and failure states.',
    nextStep: 'Show clean loading, error, empty, and saved states around data flows.',
  },
  {
    id: 3,
    name: 'SaaS workflows',
    category: 'Product',
    mentions: 6,
    evidence: 'Modern SaaS tools benefit from filtering, prioritization, and summaries.',
    nextStep: 'Model a real workflow with filtering, prioritization, and summaries.',
  },
  {
    id: 4,
    name: 'Testing and linting',
    category: 'Quality',
    mentions: 5,
    evidence: 'Reliable product work depends on clean checks and focused tests.',
    nextStep: 'Keep builds green and add focused component or domain tests.',
  },
  {
    id: 5,
    name: 'Component systems',
    category: 'Frontend',
    mentions: 4,
    evidence: 'Reusable UI patterns reduce duplicated dashboard controls.',
    nextStep: 'Extract reusable filters, metric cards, forms, and status controls.',
  },
]

export const initialTasks: ProjectTask[] = [
  {
    id: 1,
    title: 'Build a typed dashboard',
    requirement: 'React, TypeScript, state management',
    status: 'Done',
  },
  {
    id: 2,
    title: 'Add a REST client with loading and error states',
    requirement: 'REST APIs, async UI states',
    status: 'Done',
  },
  {
    id: 3,
    title: 'Write component tests',
    requirement: 'Testing, maintainability',
    status: 'In progress',
  },
  {
    id: 4,
    title: 'Extract a reusable component set',
    requirement: 'Reusable UI, clean code',
    status: 'Next',
  },
  {
    id: 5,
    title: 'Deploy a preview build',
    requirement: 'CI/CD, deployment',
    status: 'Next',
  },
]

// The sample data weights Frontend a little higher so the formula has
// something to show; recency is off.
export const initialState: SignalDeskState = {
  signals: initialSignals,
  tasks: initialTasks,
  scoring: {
    categories: legacyCategories.map((category) =>
      category.name === 'Frontend' ? { ...category, weight: 1.1 } : { ...category },
    ),
    halfLifeDays: null,
  },
}

export function emptyState(): SignalDeskState {
  return {
    signals: [],
    tasks: [],
    scoring: {
      categories: workspaceCategories.map((category) => ({ ...category })),
      halfLifeDays: null,
    },
  }
}

// Sample reference sets for the demo. Only the sample data shows them.
export const referenceProfiles: ReferenceProfile[] = [
  {
    id: 1,
    source: 'Operations Tracker',
    context: 'Full-stack dashboard profile',
    relevance: 'High',
    requirements: [
      'React',
      'TypeScript',
      'Node fundamentals',
      'Database basics',
      'Docker or cloud basics',
      'CI/CD habits',
    ],
    projectMove:
      'Most signals are already tracked. Docker and cloud basics are the main gap.',
  },
  {
    id: 2,
    source: 'Frontend Console',
    context: 'Client-side workflow profile',
    relevance: 'Medium',
    requirements: [
      'React',
      'TypeScript',
      'REST APIs',
      'Git',
      'Clean code',
      'Independent delivery',
    ],
    projectMove: 'Covered by the tracked signals. More REST practice would strengthen it.',
  },
  {
    id: 3,
    source: 'Component Studio',
    context: 'Reusable interface profile',
    relevance: 'Low',
    requirements: [
      'React',
      'Next.js',
      'TypeScript',
      'Tailwind',
      'Storybook',
      'Component libraries',
    ],
    projectMove:
      'Next.js, Tailwind, and Storybook are gaps. A component library project would cover them.',
  },
  {
    id: 4,
    source: 'SaaS Metrics Lab',
    context: 'Product analytics profile',
    relevance: 'Low',
    requirements: [
      'TypeScript',
      'Next or Astro',
      'PostgreSQL',
      'Vercel',
      'Payments',
      'Vitest',
    ],
    projectMove:
      'PostgreSQL and payments are gaps. A small checkout project would cover them.',
  },
]
