import { useEffect, useState } from 'react'
import PhotoViewer from '../PhotoViewer'
import { requestPhotos } from '../api'
import { media, mediumLabels, textFields } from '../photos'
import type { ManagedPhoto, Medium, Photo, PhotoDetails } from '../photos'
import { acceptedImages, checkImage, isGif, prepareImage } from './prepare-image'
import type { PhotoMetadata } from './read-metadata'

const blank: PhotoDetails = {
  title: '', alt: '', caption: '', date: '', location: '', camera: '', lens: '', stock: '', exposure: '', medium: 'digital', position: null,
}

const technicalFields = {
  camera: 'Camera', lens: 'Lens / focal length', stock: 'Film stock', exposure: 'Exposure',
  location: 'Location',
} as const

export default function Curator() {
  const [archive, setArchive] = useState<ManagedPhoto[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [current, setCurrent] = useState<ManagedPhoto | null>(null)
  const [pending, setPending] = useState<{ id: string; file: File } | null>(null)
  const [localUrl, setLocalUrl] = useState('')
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [imported, setImported] = useState<PhotoMetadata | null>(null)
  const [edits, setEdits] = useState<Partial<PhotoDetails>>({})
  const [showPreview, setShowPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean } | null>(null)
  const details: PhotoDetails = { ...blank, ...current, ...imported, ...edits }
  const importing = Boolean(pending && imported === null)

  useEffect(() => {
    const controller = new AbortController()
    requestPhotos<ManagedPhoto[]>('/manage/photos', { signal: controller.signal }, true).then((photos) => {
      if (controller.signal.aborted) return
      setArchive(photos)
      setLoading(false)
    }).catch((error: Error) => {
      if (controller.signal.aborted) return
      setFeedback({ message: error.message, error: true })
      setLoadFailed(true)
      setLoading(false)
    })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (!pending) return
    let active = true
    const url = URL.createObjectURL(pending.file)
    setLocalUrl(url)
    void import('./read-metadata').then(({ readTechnicalMetadata }) => readTechnicalMetadata(pending.file))
      .catch(() => ({})).then((metadata) => { if (active) setImported(metadata) })
    return () => {
      active = false
      URL.revokeObjectURL(url)
    }
  }, [pending])

  function open(photo: ManagedPhoto | null) {
    setCurrent(photo)
    setPending(null)
    setLocalUrl('')
    setSize({ width: 0, height: 0 })
    setImported(null)
    setEdits({})
    setFeedback(null)
  }

  function choose(file?: File) {
    if (!file || saving || current) return
    const error = checkImage(file)
    if (error) {
      setFeedback({ message: error, error: true })
      return
    }
    setPending({ id: crypto.randomUUID(), file })
    setImported(null)
    setLocalUrl('')
    setSize({ width: 0, height: 0 })
    setFeedback(null)
  }

  function field(name: keyof typeof textFields, label: string, type = 'text') {
    return (
      <label key={name}>
        {label}
        <input type={type} maxLength={textFields[name]} value={details[name]}
          onChange={(event) => setEdits({ ...edits, [name]: event.target.value })} />
      </label>
    )
  }

  async function save(published: boolean) {
    if (saving || importing) return
    const entry = current ?? pending
    if (!entry || ('file' in entry && !localUrl)) {
      setFeedback({ message: 'Choose a photo before saving.', error: true })
      return
    }
    if (published && (!details.title.trim() || !details.alt.trim())) {
      setFeedback({ message: 'Enter a title and an image description before publishing.', error: true })
      return
    }

    setFeedback(null)
    setSaving(true)
    const { id } = entry
    const values = { ...details, published }
    try {
      let options: RequestInit
      if (!('file' in entry)) {
        options = { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: entry.version, details: values }) }
      } else {
        const image = await prepareImage(entry.file, localUrl)
        const form = new FormData()
        form.set('details', JSON.stringify(values))
        form.set('full', image.full, image.full.type === 'image/gif' ? 'full.gif' : 'full.webp')
        form.set('thumb', image.thumb, 'thumb.webp')
        form.set('small', image.small, 'small.webp')
        options = { method: 'PUT', body: form }
      }
      const photo = await requestPhotos<ManagedPhoto>(`/manage/photos/${id}`, options, true)
      open(photo)
      setArchive((photos) => [photo, ...photos.filter((item) => item.id !== id)])
      setFeedback({ message: photo.published ? 'Photo published.' : 'Draft saved.' })
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : 'Could not save the photo.', error: true })
    } finally {
      setSaving(false)
    }
  }

  const src = current?.src ?? localUrl
  const thumbnail = current?.thumbnail ?? localUrl
  const editorDisabled = loading || loadFailed || saving
  const saveDisabled = editorDisabled || importing
  const preview: Photo = {
    ...size, ...current, ...details, id: current?.id ?? pending?.id ?? '', src, thumbnail, smallThumbnail: thumbnail,
    imageFormat: current?.imageFormat ?? (pending && isGif(pending.file) ? 'gif' : 'webp'),
  }

  return (
    <div className="curator-layout">
      <aside className="curator-sidebar">
        <div>
          <a href="/photography/" className="photo-label">← Public gallery</a>
          <p className="photo-brand">Photography curator</p>
        </div>
        <button className="photo-button photo-button-primary" type="button" onClick={() => open(null)} disabled={editorDisabled}>Add photo</button>
        <div className="curator-archive" aria-label="Saved photos">
          {loading && <p role="status">Loading archive…</p>}
          {loadFailed && <button className="photo-button" type="button" onClick={() => {
            setLoading(true); setLoadFailed(false); setFeedback(null); setAttempt(attempt + 1)
          }}>Reload archive</button>}
          {archive.map((photo) => (
            <button key={photo.id} type="button" className="curator-record" disabled={saving}
              aria-pressed={current?.id === photo.id} onClick={() => open(photo)}>
              <img src={photo.smallThumbnail} alt="" loading="lazy" />
              <span>{photo.title || 'Untitled photo'}<small className="photo-label">{photo.published ? 'Published' : 'Draft'}</small></span>
            </button>
          ))}
        </div>
      </aside>
      <main className="curator-workspace">
        <header className="curator-heading">
          <div>
            <span className="photo-label">{current ? (current.published ? 'Published' : 'Draft') : 'New entry'}</span>
            <h1>{current ? 'Edit photo' : 'Add a photograph'}</h1>
          </div>
          {(current || pending) && <button type="button" className="photo-button" disabled={editorDisabled} onClick={() => open(null)}>{current ? 'Close entry' : 'Discard'}</button>}
        </header>
        {feedback && <p className="curator-feedback" role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>}
        <div className="curator-workbench">
          <section className="curator-proof" aria-label="Image preview">
            <p className="photo-label">Image preview</p>
            <div className="curator-image" onDragOver={(event) => { if (!editorDisabled && !current) event.preventDefault() }}
              onDrop={(event) => { event.preventDefault(); if (!editorDisabled) choose(event.dataTransfer.files[0]) }}>
              {thumbnail ? <img src={thumbnail} alt={details.alt} onLoad={(event) => {
                setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
              }} onError={() => setFeedback({ message: 'The image preview could not be loaded.', error: true })} /> : (
                <p>Drop a photo here or choose a file</p>
              )}
            </div>
            <div className="curator-proof-actions">
              {!current && <label className="curator-file">
                <span>{pending?.file.name ?? 'JPEG, PNG, WebP, AVIF, or GIF'}</span>
                <input type="file" accept={acceptedImages} disabled={editorDisabled}
                  onChange={(event) => { choose(event.target.files?.[0]); event.target.value = '' }} />
              </label>}
              {src && <button type="button" className="photo-button" disabled={editorDisabled || !preview.width} onClick={() => setShowPreview(true)}>Preview lightbox</button>}
            </div>
          </section>
          <form className="curator-form" onSubmit={(event) => { event.preventDefault(); void save(current?.published ?? false) }}>
            <fieldset disabled={editorDisabled}>
              <legend>Title and classification</legend>
              {field('title', 'Photo title')}
              {field('alt', 'Image description')}
              <div className="curator-field-pair">
                <label>Medium
                  <select value={details.medium} onChange={(event) => setEdits({ ...edits, medium: event.target.value as Medium })}>
                    {media.map((medium) => <option value={medium} key={medium}>{mediumLabels[medium]}</option>)}
                  </select>
                </label>
                {field('date', 'Date taken', 'date')}
              </div>
              <label>Display order <small>Optional. 1 is the first slot. Leave blank to shuffle.</small>
                <input type="number" min={1} max={99999} step={1} value={details.position ?? ''}
                  onChange={(event) => setEdits({ ...edits, position: event.target.value ? event.target.valueAsNumber : null })} />
              </label>
            </fieldset>
            <fieldset disabled={editorDisabled}>
              <legend>Technical details</legend>
              <div className="curator-field-pair">
                {Object.entries(technicalFields).map(([name, label]) => field(name as keyof typeof technicalFields, label))}
              </div>
            </fieldset>
            <fieldset disabled={editorDisabled}>
              <legend>Curatorial note</legend>
              <label>Caption
                <textarea rows={3} maxLength={textFields.caption} value={details.caption}
                  onChange={(event) => setEdits({ ...edits, caption: event.target.value })} />
              </label>
            </fieldset>
            <div className="curator-actions">
              {current?.published ? (
                <>
                  <button className="photo-button" type="button" disabled={editorDisabled} onClick={(event) => {
                    if (event.currentTarget.form?.reportValidity()) void save(false)
                  }}>Unpublish</button>
                  <button className="photo-button photo-button-primary" type="submit" disabled={editorDisabled}>Save changes</button>
                </>
              ) : (
                <>
                  <button className="photo-button" type="submit" disabled={saveDisabled}>Save draft</button>
                  <button className="photo-button photo-button-primary" type="button" disabled={saveDisabled} onClick={(event) => {
                    if (event.currentTarget.form?.reportValidity()) void save(true)
                  }}>Publish photo</button>
                </>
              )}
              {importing && <span role="status">Reading image metadata…</span>}
              {saving && <span role="status">Saving…</span>}
            </div>
          </form>
        </div>
      </main>
      {showPreview && <PhotoViewer photo={preview} label="Preview" index={0} count={1} onClose={() => setShowPreview(false)} />}
    </div>
  )
}
