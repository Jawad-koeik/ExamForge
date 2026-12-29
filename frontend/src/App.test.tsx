import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'

import App from './App'

const user = { id: 1, email: 'sara@example.com' }

/** Open the app with a fake backend that gives one answer per address. */
function openApp(path: string, answers: Record<string, [status: number, body?: object]>) {
  const fetchMock = vi.fn(async (url: string, _options?: RequestInit) => {
    const [status, body] = answers[url]
    return new Response(body ? JSON.stringify(body) : null, { status })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return fetchMock
}

function type(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

const loggedOut: [number, object] = [401, { detail: 'Please log in.' }]

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a visitor is sent to the login page and can log in', async () => {
  const fetchMock = openApp('/', { '/api/auth/me': loggedOut, '/api/auth/login': [200, user] })
  await screen.findByRole('heading', { name: 'Log in' })

  type(/email/i, user.email)
  type(/password/i, 'correct horse battery')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

  await screen.findByText(user.email)
  const [, options] = fetchMock.mock.calls.find(([url]) => url === '/api/auth/login')!
  expect(options?.method).toBe('POST')
  expect(JSON.parse(options?.body as string)).toEqual({
    email: user.email,
    password: 'correct horse battery',
  })
})

test('a wrong password shows the message from the backend', async () => {
  openApp('/login', {
    '/api/auth/me': loggedOut,
    '/api/auth/login': [401, { detail: 'Wrong email or password.' }],
  })
  await screen.findByRole('heading', { name: 'Log in' })

  type(/email/i, user.email)
  type(/password/i, 'wrong')
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }))

  expect((await screen.findByRole('alert')).textContent).toBe('Wrong email or password.')
})

test('a visitor can sign up', async () => {
  openApp('/signup', { '/api/auth/me': loggedOut, '/api/auth/signup': [201, user] })
  await screen.findByRole('heading', { name: 'Sign up' })

  type(/email/i, user.email)
  type(/password/i, 'correct horse battery')
  fireEvent.click(screen.getByRole('button', { name: 'Sign up' }))

  await screen.findByText(user.email)
})

test('a user can log out', async () => {
  openApp('/', { '/api/auth/me': [200, user], '/api/auth/logout': [204] })

  fireEvent.click(await screen.findByRole('button', { name: 'Log out' }))

  await screen.findByRole('heading', { name: 'Log in' })
})

test('a user can delete their account', async () => {
  openApp('/', { '/api/auth/me': [200, user], '/api/auth/delete-account': [204] })
  await screen.findByText(user.email)

  type(/type your password/i, 'correct horse battery')
  fireEvent.click(screen.getByText('Delete account forever'))

  await screen.findByRole('heading', { name: 'Log in' })
})

test('a clear message appears when the backend is down', async () => {
  openApp('/', { '/api/auth/me': [502] })

  expect((await screen.findByRole('alert')).textContent).toContain("can't reach the server")
})
