import { useState, type FormEvent } from 'react'
import {
  MAX_LEVELS,
  MAX_SLOTS_PER_LEVEL,
  MAX_UNIT_NAME_LENGTH,
  MIN_LEVELS,
  MIN_SLOTS_PER_LEVEL,
  UNIT_NUTRIENT_LABELS,
  UNIT_NUTRIENTS,
  type UnitFieldErrors,
  type UnitFields,
  type UnitFieldsResult,
  type UnitSettings,
} from '../lib/hydroUnits'

type Props = {
  /** Prefix for the fields' ids, unique on the page. */
  idPrefix: string
  initial: UnitFields
  submitLabel: string
  /** Visually hidden words after the submit button's text, e.g. the unit's name. */
  submitHidden?: string
  /** Checks the fields (see checkUnitFields). */
  check: (fields: UnitFields) => UnitFieldsResult
  onSubmit: (settings: UnitSettings) => void
  /** Called on any change to a field, e.g. to close a pending confirmation. */
  onFieldChange?: () => void
  /** Shows a Cancel button when given. */
  onCancel?: () => void
}

type NumberField = 'levels' | 'slotsPerLevel'

/**
 * The add and edit form for a unit: name, nutrient strength, levels and slots per level.
 * Errors are shown under their field as text, tied to it with aria-describedby (and
 * aria-invalid); on submit, focus moves to the first field with an error, so its error is
 * read with it. Each error's container is always there (empty when valid) as a polite live
 * region, like the plant name field's, so an error still gets read when focus doesn't move
 * (Enter pressed in the field that's wrong). Errors clear as their field is changed.
 */
export function HydroUnitForm({
  idPrefix,
  initial,
  submitLabel,
  submitHidden,
  check,
  onSubmit,
  onFieldChange,
  onCancel,
}: Props) {
  const [fields, setFields] = useState<UnitFields>(initial)
  const [errors, setErrors] = useState<UnitFieldErrors>({})

  function update(change: Partial<UnitFields>, clears: keyof UnitFieldErrors | undefined) {
    setFields((f) => ({ ...f, ...change }))
    if (clears !== undefined) setErrors((e) => ({ ...e, [clears]: undefined }))
    onFieldChange?.()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = check(fields)
    if (!result.ok) {
      setErrors(result.errors)
      const first = (['name', 'levels', 'slotsPerLevel'] as const).find(
        (key) => result.errors[key] !== undefined,
      )
      if (first !== undefined) document.getElementById(`${idPrefix}-${first}`)?.focus()
      return
    }
    setErrors({})
    onSubmit(result.settings)
  }

  function errorProps(key: keyof UnitFieldErrors) {
    const error = errors[key]
    return error === undefined
      ? {}
      : { 'aria-invalid': true, 'aria-describedby': `${idPrefix}-${key}-error` }
  }

  function errorText(key: keyof UnitFieldErrors) {
    const error = errors[key]
    return (
      <p
        id={`${idPrefix}-${key}-error`}
        aria-live="polite"
        className={error === undefined ? 'field-error-empty' : 'field-error'}
      >
        {error}
      </p>
    )
  }

  function numberField(key: NumberField, label: string, min: number, max: number) {
    return (
      <div className="hydro-unit-field hydro-unit-field-number">
        <label htmlFor={`${idPrefix}-${key}`}>
          {label} <span className="hydro-unit-range">
            ({min}–{max})
          </span>
        </label>
        <input
          id={`${idPrefix}-${key}`}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={fields[key]}
          onChange={(e) => update({ [key]: e.target.value }, key)}
          {...errorProps(key)}
        />
        {errorText(key)}
      </div>
    )
  }

  return (
    <form className="hydro-unit-form" onSubmit={handleSubmit} noValidate>
      <div className="hydro-unit-fields">
        <div className="hydro-unit-field hydro-unit-field-name">
          <label htmlFor={`${idPrefix}-name`}>Name</label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            autoComplete="off"
            maxLength={MAX_UNIT_NAME_LENGTH}
            value={fields.name}
            onChange={(e) => update({ name: e.target.value }, 'name')}
            {...errorProps('name')}
          />
          {errorText('name')}
        </div>
        <div className="hydro-unit-field hydro-unit-field-nutrient">
          <label htmlFor={`${idPrefix}-nutrient`}>Nutrient strength</label>
          <select
            id={`${idPrefix}-nutrient`}
            value={fields.nutrient}
            onChange={(e) => {
              const nutrient = UNIT_NUTRIENTS.find((n) => n === e.target.value)
              if (nutrient !== undefined) update({ nutrient }, undefined)
            }}
          >
            {UNIT_NUTRIENTS.map((nutrient) => (
              <option key={nutrient} value={nutrient}>
                {UNIT_NUTRIENT_LABELS[nutrient]}
              </option>
            ))}
          </select>
        </div>
        {numberField('levels', 'Levels', MIN_LEVELS, MAX_LEVELS)}
        {numberField('slotsPerLevel', 'Slots per level', MIN_SLOTS_PER_LEVEL, MAX_SLOTS_PER_LEVEL)}
      </div>
      <div className="button-row hydro-unit-form-buttons">
        <button type="submit">
          {submitLabel}
          {submitHidden !== undefined && (
            <>
              {' '}
              <span className="visually-hidden">{submitHidden}</span>
            </>
          )}
        </button>
        {onCancel !== undefined && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
