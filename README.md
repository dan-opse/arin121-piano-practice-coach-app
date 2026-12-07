# Piano Practice Coach

Build application code for the ARIN 121 final project (Repository 2), generated with Google AI Studio Build.

Piano Practice Coach turns a pianist's piece, trouble spots and available time into a timed practice plan: a diagnosis of each trouble spot, then one block per spot with a method, a metronome tempo and a goal the student can count. After practising, the student reports how each block went and the coach reviews it and sets the focus for the next session.

- **Published app:** https://piano-practice-coach-785542703061.us-east1.run.app/
- **Prompt Development repository (Repository 1):** https://github.com/brendanreddi-cpu/arin121-final-project-prompts

## How it works

- `server.ts` sends the final tested system prompt (Cycle 4 from Repository 1, unchanged) to `gemini-4-hydrogen` as the system instruction, and retries when the model is busy.
- `src/components/StageSetup.tsx` is the setup form. "Make my plan" stays disabled until the required fields are filled.
- `src/components/PracticeBlockCard.tsx` shows one card per block with a timer, a metronome and the report form.
- `src/components/StageReview.tsx` shows the review and the next-session focus.
- `src/utils/parser.ts` turns the coach's reply into cards and review sections.

## Run locally

1. `npm install`
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` to your own key.
3. `npm run dev`

The app cannot hear the student play. It works from what the student types, defers to their teacher, and stops the session if the student reports pain.
