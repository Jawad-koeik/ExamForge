import { useQueryClient } from '@tanstack/react-query'
import { type ChangeEvent, useState } from 'react'

import { MAX_PDF_MB, uploadDocument } from '../api'

type Upload = { name: string; status: string; failed?: boolean }

export default function PdfUpload({ courseId }: { courseId: number }) {
  const [uploads, setUploads] = useState<Upload[]>([])
  const [isBusy, setIsBusy] = useState(false)
  const queryClient = useQueryClient()

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    // Lets the user choose the same file again after an error.
    event.target.value = ''
    if (files.length === 0) return

    const update = (index: number, change: Partial<Upload>) =>
      setUploads((all) => all.map((one, i) => (i === index ? { ...one, ...change } : one)))

    setIsBusy(true)
    setUploads(files.map((file) => ({ name: file.name, status: 'Waiting' })))
    for (const [index, file] of files.entries()) {
      try {
        if (file.size > MAX_PDF_MB * 1024 * 1024) {
          throw new Error(`This file is too big. The limit is ${MAX_PDF_MB} MB.`)
        }
        update(index, { status: 'Uploading 0%' })
        await uploadDocument(courseId, file, (percent) =>
          update(index, { status: percent < 100 ? `Uploading ${percent}%` : 'Checking the PDF' }),
        )
        update(index, { status: 'Done' })
        queryClient.invalidateQueries({ queryKey: ['documents', courseId] })
      } catch (error) {
        update(index, { status: (error as Error).message, failed: true })
      }
    }
    setIsBusy(false)
  }

  return (
    <div className="mt-4">
      <label className="block">
        Add PDFs
        <input
          type="file"
          accept="application/pdf,.pdf"
          multiple
          disabled={isBusy}
          onChange={handleFiles}
          aria-describedby="upload-help"
          className="mt-1 block w-full rounded border border-gray-400 p-2 disabled:opacity-50"
        />
      </label>
      <p id="upload-help" className="mt-1 text-sm text-gray-600">
        Up to {MAX_PDF_MB} MB and 300 pages each. Scanned PDFs don't work. Upload only files you are
        allowed to use.
      </p>
      <ul aria-live="polite" className="mt-2 space-y-1">
        {uploads.map((upload, index) => (
          <li key={index} className={upload.failed ? 'text-red-700' : undefined}>
            {upload.name}: {upload.status}
          </li>
        ))}
      </ul>
    </div>
  )
}
