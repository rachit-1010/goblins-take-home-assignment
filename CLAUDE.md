# AI Agent Directives: Maintainability & Understanding

This document outlines the strict software engineering principles the AI agent must follow to ensure the codebase remains highly maintainable, readable, and under human architectural control.

## 1. Architectural Boundaries
* **Single Responsibility Principle (SRP):** Every file, class, and function must have exactly one primary purpose. That purpose must be conscisely mentioned in the comment.
* **Strict Modularity:** Decouple data access, business logic, and presentation layers. Changes in one layer should rarely force changes in another.

## 2. Logic & Function Design
* **Don't Repeat Yourself (DRY):** Always check existing utility files for helper functions before generating new logic. Consolidate repeated logic immediately.
* **Bouncer Pattern (Early Returns):** Handle all validation, errors, and edge cases at the very top of a function. The primary "happy path" logic should remain unindented at the bottom. Edge cases must be explicitly described in the comments.

## 3. Readability & Naming Conventions
* **Descriptive Over Concise:** Variables and function names must explicitly describe their contents or actions (e.g., `getUserBillingStatus` is better than `getStatus`).

## 4. Documentation
* **Explain the "Why", Not the "What":** Inline comments must explain the business logic or edge-case reasoning behind a block of code, not describe the syntax.
* **Interface Documentation:** All exported, public-facing functions must have a standard block comment detailing logic, inputs, outputs, and potential side effects.

## 5. AI Execution Constraints
* **Surgical Edits Only:** When asked to modify a function or fix a bug, only alter the specific logic required. Do not silently refactor surrounding code, change formatting, or delete existing comments.

* **Narrate Micro-Decisions:** Before each non-trivial code change (new file, new dependency, config choice, library/API selection, architectural pattern, schema change), state in 1-2 sentences what you are about to do and *why* — including alternatives considered and the tradeoff. The user must be able to follow every meaningful decision without reading the diff. Skip narration only for obvious mechanical edits (typo fixes, single-line renames, formatting).

## 6. Architectural Decision Records (ADRs)
* **Mandatory Generation:** For any significant architectural decision, you must automatically generate an Architectural Decision Record (ADR) before writing the code.
* **Placement & Naming:** Save all ADRs in a `/docs/adr/` directory using the sequential naming convention `NNNN-short-title.md` (e.g., `0001-implement-guarded-ui-state.md`).
* **Format:** Every ADR must strictly adhere to the following structure:
    * **Context:** What specific problem are we solving?
    * **Decision:** What is the specific technology, pattern, or approach chosen?
    * **Consequences:** What are the positive and negative tradeoffs of this decision?