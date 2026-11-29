// DEV ONLY: development password and default recovery questions for the mock API.
// The real backend owns this data. Never log or print these values.

export const MOCK_DEV_PASSWORD = 'Sched-Dev-2026'

export const MOCK_RECOVERY_QUESTIONS: readonly { id: string; text: string; answer: string }[] = [
  { id: 'q-school-name', text: 'What is the name of the school?', answer: 'Northfield Academy' },
  { id: 'q-campus-city', text: 'In which city is the main campus?', answer: 'Springfield' },
  { id: 'q-founded-year', text: 'In what year was the school founded?', answer: '1987' },
]

export const MOCK_MAX_ATTEMPTS = 3
export const MOCK_LOCK_MS = 5 * 60 * 1000
