import { useEffect, useState } from 'react'
import { Camera, X } from '@/components/ui/icons'
import Modal from '@/features/explore/modal'
import { useLanguage } from '@/contexts/language-context'

const NAME = 'marcodantonio-esplora.jpg'

type PhotoProps = { onTake: () => Promise<Blob | null>; onLeave: () => void }

/** The camera: the page is empty, and the picture stays on the device of the visitor. */
export default function Photo({ onTake, onLeave }: PhotoProps) {
  const { t } = useLanguage()
  const { title, hint, take, leave, ready, save, share, again, picture } = t.explore.photo
  const [shot, setShot] = useState<{ file: File; url: string } | null>(null)
  const canShare = shot !== null && Boolean(navigator.canShare?.({ files: [shot.file] }))

  useEffect(
    () => () => {
      if (shot) {
        URL.revokeObjectURL(shot.url)
      }
    },
    [shot]
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !shot) {
        onLeave()
      }
    }

    window.addEventListener('keydown', onKey)

    return () => window.removeEventListener('keydown', onKey)
  }, [shot, onLeave])

  const onShot = async () => {
    const blob = await onTake()

    if (blob) {
      const file = new File([blob], NAME, { type: blob.type })

      setShot({ file, url: URL.createObjectURL(file) })
    }
  }

  return (
    <>
      <section data-part="camera" aria-label={title}>
        <p>{hint}</p>
        <button type="button" data-part="action" onClick={onShot}>
          <Camera aria-hidden="true" />
          {take}
        </button>
        <button type="button" data-part="action" data-tone="quiet" onClick={onLeave}>
          <X aria-hidden="true" />
          {leave}
        </button>
      </section>
      {shot && (
        <Modal title={ready} onClose={() => setShot(null)}>
          <img src={shot.url} alt={picture} />
          <menu>
            <li>
              <button type="button" data-part="action" data-tone="quiet" onClick={() => setShot(null)}>
                {again}
              </button>
            </li>
            {/* A visitor who closes the share sheet did nothing wrong. */}
            {canShare && (
              <li>
                <button
                  type="button"
                  data-part="action"
                  data-tone="quiet"
                  onClick={() => navigator.share({ files: [shot.file] }).catch(() => undefined)}
                >
                  {share}
                </button>
              </li>
            )}
            <li>
              <a data-part="action" href={shot.url} download={NAME}>
                {save}
              </a>
            </li>
          </menu>
        </Modal>
      )}
    </>
  )
}
