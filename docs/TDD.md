# ExamForge TDD (how we build it)

## 1. Technology
- **Backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic
- **Database:** MySQL 8.4, `utf8mb4` text for accents and symbols
- **Frontend:** React, TypeScript, Vite, Tailwind, TanStack Query
- **PDF and export:** pypdfium2, WeasyPrint, python-docx
- **AI:** Gemini first, behind `LLMProvider` and `Embedder` interfaces

## 2. Containers
- `db`: MySQL
- `backend`: the API
- `worker`: same code as the backend, runs slow tasks from the `jobs` table
- `frontend`: the website

The database and PDFs use Docker volumes, so they survive restarts.

## 3. Database tables

| Table | Main contents |
| --- | --- |
| `users` | email, password hash |
| `failed_logins` | email, time of each recent wrong password |
| `courses` | owner, name, subject, level, language |
| `documents` | course, file name, page count, status |
| `chapters` | document, title, start page, end page |
| `chunks` | document, page, text, embedding, embedding model |
| `summaries` | course, chosen chapters, length, content with pages |
| `exams` | course, settings, status, total marks |
| `questions` | exam, position, type, text, choices, answer, marking scheme, marks |
| `question_sources` | question, document, page, quote |
| `attempts` | user, exam, start time, end time, score |
| `answers` | attempt, question, response, marks |
| `jobs` | user, type, status, progress, error, created time |

## 4. Main flows
**PDF processing:** check type, size and pages → extract text per page → suggest chapters from the PDF's contents list, or one chapter if there is none → split into chunks that stay within one page → embed → save.

**Summary:** summarize the whole chapter in parts → combine → check that every cited page is in the chosen chapters.

**Exam:**
1. Code decides how many questions and marks each chapter gets.
2. MySQL returns the chunks from the chosen pages.
3. NumPy finds the most relevant ones.
4. The AI returns questions as JSON.
5. Pydantic checks the structure, and code checks that each quote is on its cited page.
6. Failed questions are retried up to twice, then reported.
7. Code makes sure the marks equal the total.

## 5. API groups
`/auth`, `/courses`, `/documents`, `/chapters`, `/summaries`, `/exams`, `/questions`, `/attempts`, `/exports`, `/jobs`

Slow requests return a job number, and the website checks its progress.

## 6. Security
- Passwords hashed with argon2.
- Login token in an httpOnly, SameSite cookie, Secure when online.
- Limited login attempts: 10 wrong passwords block that email for 15 minutes.
- Ownership checked on every request; other users' content returns "not found".
- PDFs stored under random names, never publicly accessible.
- PDF text is treated as untrusted data, because it could contain hidden instructions for the AI.
- Secrets only in `.env`, which Git ignores.

## 7. Starting limits
50 MB and 300 pages per PDF, 20 generations per user per day. All adjustable in settings.

## 8. Tests
- **Backend:** pytest, using a real MySQL test database and a fake AI.
- **Frontend:** Vitest.
- **Quality:** a small set of English and French PDFs, reviewed by hand.
- **GitHub Actions:** runs ruff and all automatic tests on each push.

## 9. Milestones
1. Skeleton and accounts
2. Courses and PDF upload
3. PDF processing
4. AI connection
5. Summaries
6. Exams with sources
7. Editor and practice mode
8. PDF and Word export
9. Quality checks
10. Live demo
