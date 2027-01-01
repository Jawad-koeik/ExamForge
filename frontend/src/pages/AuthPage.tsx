import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'

import { login, signup } from '../api'

const text = {
  login: {
    title: 'Log in',
    question: 'No account yet?',
    otherPath: '/signup',
    otherTitle: 'Sign up',
  },
  signup: {
    title: 'Sign up',
    question: 'Already have an account?',
    otherPath: '/login',
    otherTitle: 'Log in',
  },
}

export default function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const queryClient = useQueryClient()
  const submit = useMutation({
    mutationFn: mode === 'login' ? login : signup,
    onSuccess: (user) => {
      // Forget what the previous user of this browser loaded, such as their courses.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' })
      queryClient.setQueryData(['me'], user)
    },
  })
  const { title, question, otherPath, otherTitle } = text[mode]
  const isSignup = mode === 'signup'

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    submit.mutate({ email, password })
  }

  return (
    <main className="mx-auto max-w-sm p-8">
      <h1 className="text-3xl font-bold">ExamForge</h1>
      <h2 className="mt-6 text-xl font-semibold">{title}</h2>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <label className="block">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded border border-gray-400 p-2"
          />
        </label>
        <label className="block">
          Password
          <input
            type="password"
            required
            minLength={isSignup ? 10 : undefined}
            maxLength={128}
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            aria-describedby={isSignup ? 'password-help' : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded border border-gray-400 p-2"
          />
        </label>
        {isSignup && (
          <p id="password-help" className="text-sm text-gray-600">
            At least 10 characters.
          </p>
        )}
        {submit.isError && (
          <p role="alert" className="text-red-700">
            {submit.error.message}
          </p>
        )}
        <button
          disabled={submit.isPending}
          className="w-full rounded bg-blue-700 p-2 text-white disabled:opacity-50"
        >
          {title}
        </button>
      </form>
      <p className="mt-4">
        {question}{' '}
        <Link to={otherPath} className="text-blue-700 underline">
          {otherTitle}
        </Link>
      </p>
    </main>
  )
}
