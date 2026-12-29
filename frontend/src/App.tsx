import { useQuery } from '@tanstack/react-query'

type Health = { backend: string; database: string }

async function fetchHealth(): Promise<Health> {
  const response = await fetch('/api/health')
  // 503 means the backend is running but the database is not.
  if (!response.ok && response.status !== 503) {
    throw new Error(`Health check failed with status ${response.status}`)
  }
  return response.json()
}

function Status({ name, ok }: { name: string; ok: boolean }) {
  return (
    <li className="flex justify-between gap-8">
      <span>{name}</span>
      <span className={ok ? 'text-green-700' : 'text-red-700'}>
        {ok ? 'Connected' : 'Not connected'}
      </span>
    </li>
  )
}

export default function App() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 5000,
    retry: false,
  })

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-3xl font-bold">ExamForge</h1>
      <p className="mt-2 text-gray-600">Summaries and exams from your course PDFs.</p>
      {health.isPending ? (
        <p className="mt-6">Checking the connection...</p>
      ) : (
        <ul className="mt-6 space-y-2">
          <Status name="Backend" ok={!health.isError && health.data.backend === 'ok'} />
          <Status name="Database" ok={!health.isError && health.data.database === 'ok'} />
        </ul>
      )}
    </main>
  )
}
