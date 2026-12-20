import { Fragment } from 'react'

/**
 * A plant name that may wrap after each "/" ("Bottle gourd (birdhouse/<wbr>hard-shell)"),
 * so a long slashed word breaks there instead of mid-word in a narrow column. Display
 * only: <wbr> adds no text, so the name read by screen readers and used in labels is the
 * same, and the stored name is never changed.
 */
export function BreakableName({ name }: { name: string }) {
  const parts = name.split('/')
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {part}
          {i < parts.length - 1 && (
            <>
              /<wbr />
            </>
          )}
        </Fragment>
      ))}
    </>
  )
}
