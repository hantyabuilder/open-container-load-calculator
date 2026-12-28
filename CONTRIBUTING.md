# Contributing to open-container-load-calculator

Thank you for contributing to `open-container-load-calculator`.

## Development Workflow

1. Fork and clone the repository.
2. Install dependencies (`npm install`).
3. Keep pure computational geometry and logistics math decoupled under `src/engine/`.
4. Add unit tests in `src/engine/*.test.ts` using `node:test` and `node:assert/strict`.
5. Run checks before opening a pull request:
   - `npm run lint`
   - `npm run build`
   - `npx --yes tsx --test src/engine/packer.test.ts src/utils/exports.test.ts`
