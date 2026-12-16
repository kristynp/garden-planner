import { plantPhotoUrl } from '../lib/plantPhotos'

/** Shown at 56px (the files are 112px, for sharp 2x screens); CSS shrinks it on narrow screens. */
export const PHOTO_SIZE = 56

/**
 * A small photo of a plant, beside its name. Decorative (alt=""), since the name is right
 * next to it. A plant without a photo gets a same-size plain tint so names stay aligned.
 */
export function PlantPhoto({ plantId }: { plantId: string }) {
  return <SmallPhoto url={plantPhotoUrl(plantId)} />
}

/**
 * The small decorative photo (or same-size placeholder) used beside a name: by PlantPhoto,
 * and by the problem rows on the Plant health and Hydroponics pages.
 */
export function SmallPhoto({ url }: { url: string | undefined }) {
  if (url === undefined) {
    return <span className="plant-photo plant-photo-placeholder" aria-hidden="true" />
  }
  return (
    <img
      className="plant-photo"
      src={url}
      alt=""
      width={PHOTO_SIZE}
      height={PHOTO_SIZE}
      loading="lazy"
      decoding="async"
    />
  )
}
