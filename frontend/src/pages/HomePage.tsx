import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'

import { deleteAccount, logout, type User } from '../api'

export default function HomePage({ user }: { user: User }) {
  const [password, setPassword] = useState('')
  const queryClient = useQueryClient()
  const onSuccess = () => queryClient.setQueryData(['me'], null)
  const leave = useMutation({ mutationFn: logout, onSuccess })
  const remove = useMutation({ mutationFn: deleteAccount, onSuccess })

  function handleDelete(event: FormEvent) {
    event.preventDefault()
    remove.mutate(password)
  }

  return (
    <main className="mx-auto max-w-2xl p-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">ExamForge</h1>
        <button onClick={() => leave.mutate()} disabled={leave.isPending} className="underline">
          Log out
        </button>
      </header>
      {leave.isError && (
        <p role="alert" className="mt-2 text-red-700">
          {leave.error.message}
        </p>
      )}
      <p className="mt-6">
        Logged in as <strong>{user.email}</strong>
      </p>
      <p className="mt-2 text-gray-600">Your courses will appear here.</p>

      <details className="mt-12">
        <summary className="cursor-pointer text-red-700">Delete my account</summary>
        <form onSubmit={handleDelete} className="mt-4 max-w-sm space-y-4">
          <p>This deletes your account and all its data. It can't be undone.</p>
          <label className="block">
            Type your password to confirm
            <input
              type="password"
              required
              maxLength={128}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded border border-gray-400 p-2"
            />
          </label>
          {remove.isError && (
            <p role="alert" className="text-red-700">
              {remove.error.message}
            </p>
          )}
          <button
            disabled={remove.isPending}
            className="rounded bg-red-700 px-4 py-2 text-white disabled:opacity-50"
          >
            Delete account forever
          </button>
        </form>
      </details>
    </main>
  )
}
