import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import {
  ApiError,
  type CourseData,
  type CourseDocument,
  deleteCourse,
  deleteDocument,
  documentUrl,
  editCourse,
  getCourse,
  getDocuments,
} from '../api'
import CourseForm, { courseDetails } from '../components/CourseForm'
import PdfUpload from '../components/PdfUpload'

export default function CoursePage() {
  const courseId = Number(useParams().courseId)
  const [isEditing, setIsEditing] = useState(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const course = useQuery({
    queryKey: ['course', courseId],
    queryFn: () => getCourse(courseId),
    // Asking again doesn't help when the backend gave a clear answer.
    retry: (count, error) => !(error instanceof ApiError) && count < 3,
  })
  const documents = useQuery({
    queryKey: ['documents', courseId],
    queryFn: () => getDocuments(courseId),
    enabled: course.isSuccess,
  })
  const edit = useMutation({
    mutationFn: (data: CourseData) => editCourse(courseId, data),
    onSuccess: (changed) => {
      queryClient.setQueryData(['course', courseId], changed)
      queryClient.invalidateQueries({ queryKey: ['courses'] })
      setIsEditing(false)
    },
  })
  const remove = useMutation({
    mutationFn: () => deleteCourse(courseId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['courses'] })
      navigate('/')
    },
  })
  const removeDocument = useMutation({
    mutationFn: deleteDocument,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['documents', courseId] }),
  })

  function handleDeleteCourse(name: string) {
    if (window.confirm(`Delete "${name}" and all its PDFs? This can't be undone.`)) remove.mutate()
  }

  function handleDeleteDocument(document: CourseDocument) {
    if (window.confirm(`Delete "${document.file_name}"? This can't be undone.`)) {
      removeDocument.mutate(document.id)
    }
  }

  const backLink = (
    <Link to="/" className="text-blue-700 underline">
      All courses
    </Link>
  )
  if (course.isPending) return <p className="p-8">Loading...</p>
  if (course.isLoadingError) {
    return (
      <main className="mx-auto max-w-2xl p-8">
        {backLink}
        <p role="alert" className="mt-6">
          {course.error.message}
        </p>
      </main>
    )
  }

  const error = remove.error ?? removeDocument.error ?? documents.error
  return (
    <main className="mx-auto max-w-2xl p-8">
      {backLink}
      <h1 className="mt-6 text-3xl font-bold break-words">{course.data.name}</h1>
      <p className="mt-1 text-gray-600">{courseDetails(course.data)}</p>
      <div className="mt-4 flex gap-4">
        <button onClick={() => setIsEditing(!isEditing)} className="underline">
          {isEditing ? 'Cancel' : 'Edit course'}
        </button>
        <button
          onClick={() => handleDeleteCourse(course.data.name)}
          disabled={remove.isPending}
          className="text-red-700 underline disabled:opacity-50"
        >
          Delete course
        </button>
      </div>
      {isEditing && (
        <CourseForm
          course={course.data}
          button="Save changes"
          isPending={edit.isPending}
          error={edit.error}
          onSubmit={(data) => edit.mutate(data)}
        />
      )}
      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error.message}
        </p>
      )}

      <section className="mt-8">
        <h2 className="text-xl font-semibold">PDFs</h2>
        <PdfUpload key={courseId} courseId={courseId} />
        {documents.isPending && <p className="mt-4">Loading...</p>}
        {documents.data?.length === 0 && <p className="mt-4 text-gray-600">No PDFs yet.</p>}
        <ul className="mt-4 space-y-2">
          {documents.data?.map((document) => (
            <li
              key={document.id}
              className="flex items-center justify-between gap-4 rounded border border-gray-300 p-4"
            >
              <div className="min-w-0">
                <a
                  href={documentUrl(document.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="break-words text-blue-700 underline"
                >
                  {document.file_name}
                </a>
                <p className="text-sm text-gray-600">
                  {document.page_count} {document.page_count === 1 ? 'page' : 'pages'}
                </p>
              </div>
              <button
                onClick={() => handleDeleteDocument(document)}
                disabled={removeDocument.isPending}
                aria-label={`Delete ${document.file_name}`}
                className="text-red-700 underline disabled:opacity-50"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
