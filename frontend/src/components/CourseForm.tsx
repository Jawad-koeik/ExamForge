import { type FormEvent, useState } from 'react'

import type { CourseData } from '../api'

const levels = { school: 'School', university: 'University' }
const languages = { english: 'English', french: 'French' }

export const courseDetails = ({ subject, level, language }: CourseData) =>
  [subject, levels[level], languages[language]].join(' · ')

const emptyCourse: CourseData = { name: '', subject: '', level: 'school', language: 'english' }

type Props = {
  course?: CourseData
  button: string
  isPending: boolean
  error: Error | null
  onSubmit: (data: CourseData) => void
}

export default function CourseForm({
  course = emptyCourse,
  button,
  isPending,
  error,
  onSubmit,
}: Props) {
  const [name, setName] = useState(course.name)
  const [subject, setSubject] = useState(course.subject)
  const [level, setLevel] = useState(course.level)
  const [language, setLanguage] = useState(course.language)
  const inputStyle = 'mt-1 w-full rounded border border-gray-400 p-2'

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    onSubmit({ name, subject, level, language })
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <label className="block">
        Course name
        <input
          required
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={inputStyle}
        />
      </label>
      <label className="block">
        Subject
        <input
          required
          maxLength={100}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          className={inputStyle}
        />
      </label>
      <label className="block">
        Level
        <select
          value={level}
          onChange={(event) => setLevel(event.target.value as CourseData['level'])}
          className={inputStyle}
        >
          {Object.entries(levels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        Language
        <select
          value={language}
          onChange={(event) => setLanguage(event.target.value as CourseData['language'])}
          className={inputStyle}
        >
          {Object.entries(languages).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-red-700">
          {error.message}
        </p>
      )}
      <button
        disabled={isPending}
        className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50"
      >
        {button}
      </button>
    </form>
  )
}
