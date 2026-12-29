import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

import App from './App'

test('shows that the backend and database are connected', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ backend: 'ok', database: 'ok' })),
  )

  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  )

  expect(await screen.findAllByText('Connected')).toHaveLength(2)
})
