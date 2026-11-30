import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import boundaries from 'eslint-plugin-boundaries'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

/**
 * Feature-Sliced Design layers, top to bottom. A layer may import only from
 * the layers listed after it. Imports between two slices of the same layer
 * are forbidden; imports inside one slice are internal and always allowed.
 */
const LAYERS = ['app', 'pages', 'widgets', 'features', 'entities', 'shared']
const SLICED_LAYERS = ['pages', 'widgets', 'features', 'entities']
// Public-API rule, folded into the layer rule: a slice is reachable only through
// its root index.ts. Shared segments may also expose sub-entry points such as
// @/shared/api/mock or @/shared/lib/test (`*/index.ts`).
const PUBLIC_API = {
  sliced: 'index.ts',
  shared: ['index.ts', '*/index.ts'],
}

const layerPolicies = LAYERS.flatMap((layer, index) =>
  LAYERS.slice(index + 1).map((lower) => ({
    from: { element: { type: layer } },
    allow: {
      to: {
        element: {
          type: lower,
          fileInternalPath: lower === 'shared' ? PUBLIC_API.shared : PUBLIC_API.sliced,
        },
      },
    },
  })),
)

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['tamagui', '@tamagui/*', '@heroicons/react', '@heroicons/react/*'],
              message: 'Import UI libraries only inside src/shared/ui',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/shared/ui/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { boundaries },
    settings: {
      'import/resolver': {
        typescript: { project: './tsconfig.app.json' },
      },
      'boundaries/include': ['src/**/*'],
      'boundaries/elements': [
        { type: 'app', pattern: 'src/app' },
        ...SLICED_LAYERS.map((layer) => ({
          type: layer,
          pattern: `src/${layer}/*`,
          capture: ['slice'],
        })),
        // `shared` has no slices: each segment (ui, api, lib, config) is one element.
        { type: 'shared', pattern: 'src/shared/*', capture: ['segment'] },
      ],
    },
    rules: {
      // Layer rule + public-API rule: only downward imports, and only through index.ts.
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            ...layerPolicies,
            // Segments of `shared` may use each other's public API (for example ui -> lib).
            {
              from: { element: { type: 'shared' } },
              allow: { to: { element: { type: 'shared', fileInternalPath: PUBLIC_API.shared } } },
            },
          ],
          message:
            'FSD: "{{ from.element.type }}" may not import "{{ to.element.type }}/{{ to.element.fileInternalPath }}". Import only from lower layers, through their public API (index.ts), never from a sibling slice.',
        },
      ],
    },
  },
])
