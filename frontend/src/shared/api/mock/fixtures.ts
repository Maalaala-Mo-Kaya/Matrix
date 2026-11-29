// DEV ONLY: development password and default recovery questions for the mock API.
// Single source of truth: mock-server/seed.json, which also seeds the Vite dev
// API's db.json. The real backend owns this data. Never log or print these values.
import seed from '../../../../mock-server/seed.json'
import { SCHOOL_KEYS, type SchoolData } from '../../../../mock-server/school.ts'

type SeedQuestion = { id: string; text: string; answer: string }

const readSchool = (): SchoolData =>
  Object.fromEntries(SCHOOL_KEYS.map((key) => [key, seed[key]])) as unknown as SchoolData

// Values are read through /* @__PURE__ */ calls so production builds, which use
// httpApi, tree-shake the seed (and its plain-text dev values) out of the bundle.
const readPassword = (): string => seed.admin_account.password
const readQuestions = (): readonly SeedQuestion[] =>
  seed.security_questions.map(({ id, text, answer }) => ({ id, text, answer }))

export const MOCK_DEV_PASSWORD: string = /* @__PURE__ */ readPassword()

export const MOCK_RECOVERY_QUESTIONS: readonly SeedQuestion[] = /* @__PURE__ */ readQuestions()

/** Sample school records, terms and the workspace term for the in-browser mock. */
export const MOCK_SCHOOL: SchoolData = /* @__PURE__ */ readSchool()

export const MOCK_MAX_ATTEMPTS = 3
export const MOCK_LOCK_MS = 5 * 60 * 1000
