# ExamForge

**Turn course PDFs into summaries, exams and answer keys, with every question citing the page it came from.**

ExamForge is a full-stack web app for students and teachers, at school or university. Upload your course PDFs, pick chapters, and get a summary to study from, an exam to practise in the app, or a ready-to-print exam with an answer key and marking scheme. Built by a CS student who also teaches high school biology and chemistry, to solve a real problem in my own classes.

> Status: in development (milestone 2 of 10).

## Features

- Sign up and log in, with one account type for students and teachers
- Create courses (subject, level, language) and upload PDF chapters
- English and French courses
- Automatic text extraction, chunking and embeddings, keeping page numbers
- Short or detailed summaries with key terms and page numbers
- Exam builder: chapters or page ranges, duration, total marks, question types and difficulty
- Practice mode: answer in the app, then see the answer key and source pages
- General or Lebanese-curriculum exam layout with marks for each part
- Answer key with a marking scheme
- Edit, reorder or regenerate a single question
- Export the exam and key to PDF and Word

### Planned

- Arabic courses
- Classes and shared exams
- AI marking of written answers
- Question bank and A/B exam versions
- Bloom's level tags and difficulty balance
- Flashcards
- OCR for scanned PDFs, images in exams
- Android app
- MCP server so AI assistants can create exams from a user's library

## How it works

1. **Ingestion:** PDF upload, text extracted per page, split into chunks, embedded and stored in MySQL.
2. **Summaries:** the whole chapter is summarized in parts, then combined, keeping page numbers.
3. **Exams:** exam settings, the most relevant chunks are retrieved per chapter, the model returns JSON, which is validated with Pydantic, checked against the cited pages and saved with its sources.

The AI layer is swappable: Gemini first, with Groq, OpenRouter or a local Ollama model to follow, chosen by one setting.

## Tech stack

| Part | Choice |
| --- | --- |
| Backend | Python 3.12, FastAPI, Pydantic v2 |
| Database | MySQL 8.4, NumPy for similarity search, SQLAlchemy 2, Alembic |
| PDF | pypdfium2 |
| AI | Own LLMProvider and Embedder interfaces with adapters |
| Frontend | React, TypeScript, Vite, Tailwind, TanStack Query |
| Export | WeasyPrint, python-docx |
| Auth | JWT in an httpOnly cookie, argon2 |
| Tests and CI | pytest, Vitest, ruff, GitHub Actions |
| Deploy | Docker Compose |

## Quick start

```bash
cp .env.example .env   # then set the passwords and SECRET_KEY in .env
docker compose up
```

Then open http://localhost:5173.

## Documentation

- [Product requirements](docs/PRD.md): what we build
- [Technical design](docs/TDD.md): how we build it

## Roadmap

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

## License

MIT
