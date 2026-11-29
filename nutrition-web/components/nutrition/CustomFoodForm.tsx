'use client'

import React, { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronUp, Trash2, X } from 'lucide-react'
import {
  FoodItem,
  GNAME,
  META,
  ORDER,
  buildCustomFood,
  convertBasisValues,
  valuesPer,
} from '@/lib/nutrition/engine'

const MACRO: Array<[string, string, string]> = [
  ['k', 'Calories', 'kcal'],
  ['p', 'Protein', 'g'],
  ['c', 'Carbohydrates', 'g'],
  ['f', 'Fat', 'g'],
]

interface CustomFoodFormProps {
  initial: Partial<FoodItem> | null
  onSave: (food: FoodItem) => void
  onCancel: () => void
  onDelete?: (food: FoodItem) => void
}

export function CustomFoodForm({ initial, onSave, onCancel, onDelete }: CustomFoodFormProps) {
  const editing = !!initial?.custom && !!initial?.id
  const perServing = Array.isArray(initial?.v) && initial?.u === 's'

  const [name, setName] = useState(initial?.n || '')
  const [brand, setBrand] = useState(initial?.brand || '')
  const [sLabel, setSLabel] = useState(initial?.sv?.[0]?.l || (perServing && initial?.s) || '1 serving')

  // Extract weight from serving string if available (fixes original default-100g bug on per-serving OFF items)
  const inferredG = (() => {
    if (initial?.sv?.[0]?.g) return initial.sv[0].g
    const m = (initial?.s || '').match(/(\d+(?:\.\d+)?)\s*g/i)
    return m ? Number(m[1]) : 100
  })()
  const [sG, setSG] = useState(String(inferredG))
  const [extra, setExtra] = useState<Array<{ l: string; g: string }>>(
    (initial?.sv || []).slice(1).map((x) => ({ l: x.l, g: String(x.g) }))
  )

  const hasValues = Array.isArray(initial?.v)
  const [basis, setBasis] = useState<'serving' | '100'>(hasValues && !perServing ? '100' : 'serving')
  const [vals, setVals] = useState<Record<string, string>>(
    hasValues ? valuesPer(initial as FoodItem, perServing ? 1 : 100) : {}
  )
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [err, setErr] = useState('')

  const setVal = (k: string, v: string) => setVals((o) => ({ ...o, [k]: v }))

  // Bug-fixed basis switch: converts existing numbers cleanly instead of leaving stale per-100g numbers as per-serving!
  const handleBasisSwitch = (nextBasis: 'serving' | '100') => {
    if (nextBasis === basis) return
    const g = parseFloat(sG) || 100
    setVals((prev) => convertBasisValues(prev, basis, nextBasis, g))
    setBasis(nextBasis)
  }

  const save = () => {
    setErr('')
    const n = name.trim()
    if (!n) return setErr('Give the food a name.')
    if (!(parseFloat(sG) > 0)) return setErr('Enter the serving weight in grams.')
    const v = { ...vals }
    if (!(parseFloat(v.k) >= 0) || v.k === '' || v.k == null) {
      const p = parseFloat(v.p) || 0
      const c = parseFloat(v.c) || 0
      const f = parseFloat(v.f) || 0
      if (p + c + f > 0) {
        v.k = String(Math.round(4 * p + 4 * c + 9 * f))
      } else {
        return setErr('Enter calories (or protein, carbs and fat).')
      }
    }
    onSave(
      buildCustomFood({
        id: initial?.id,
        name: n,
        brand,
        servingLabel: sLabel,
        servingG: sG,
        basis,
        values: v,
        extra,
        ean: initial?.ean,
      })
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 pb-1">
        <button
          onClick={onCancel}
          aria-label="Back"
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: 'var(--og-surface-3)' }}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h3 className="text-base font-bold">
          {editing ? 'Edit custom food' : initial?.ean ? 'Add scanned product' : 'New custom food'}
        </h3>
        <span className="w-9" />
      </div>

      <input
        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
        placeholder="Food or supplement name (e.g. Whey Isolate Chocolate)"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
        placeholder="Brand (optional)"
        value={brand}
        onChange={(e) => setBrand(e.target.value)}
      />

      {initial?.ean && (
        <div
          className="p-3 rounded-xl text-xs leading-relaxed"
          style={{ background: 'var(--og-acc-soft)', color: 'var(--og-label)' }}
        >
          Barcode <b className="font-mono">{initial.ean}</b> will be saved with this food — future scans will match it
          instantly, even offline.
        </div>
      )}

      <div className="text-[11px] font-semibold uppercase tracking-wider pt-1" style={{ color: 'var(--og-label-2)' }}>
        Serving size
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="space-y-1">
          <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
            Label
          </span>
          <input
            className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent"
            value={sLabel}
            onChange={(e) => setSLabel(e.target.value)}
            placeholder="e.g. 1 scoop"
          />
        </label>
        <label className="space-y-1">
          <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
            Weight (g)
          </span>
          <input
            className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent tabular-nums"
            inputMode="decimal"
            value={sG}
            onChange={(e) => setSG(e.target.value)}
          />
        </label>
      </div>

      {extra.map((x, i) => (
        <div key={i} className="grid grid-cols-2 gap-2 items-center">
          <input
            className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent"
            placeholder="e.g. 1 cup"
            value={x.l}
            onChange={(e) => setExtra(extra.map((y, j) => (j === i ? { ...y, l: e.target.value } : y)))}
          />
          <div className="flex items-center gap-1.5">
            <input
              className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent tabular-nums"
              inputMode="decimal"
              placeholder="grams"
              value={x.g}
              onChange={(e) => setExtra(extra.map((y, j) => (j === i ? { ...y, g: e.target.value } : y)))}
            />
            <button
              onClick={() => setExtra(extra.filter((_, j) => j !== i))}
              aria-label="Remove serving"
              className="p-2 rounded-full opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => setExtra([...extra, { l: '', g: '' }])}
        className="text-xs font-semibold"
        style={{ color: 'var(--og-acc)' }}
      >
        + Add another serving size
      </button>

      <div className="text-[11px] font-semibold uppercase tracking-wider pt-1" style={{ color: 'var(--og-label-2)' }}>
        Nutrition values per
      </div>
      <div className="flex p-1 rounded-full text-xs font-semibold" style={{ background: 'var(--og-surface-3)' }}>
        <button
          type="button"
          onClick={() => handleBasisSwitch('serving')}
          className="flex-1 py-1.5 rounded-full transition"
          style={basis === 'serving' ? { background: 'var(--og-surface-2)', color: 'var(--og-label)' } : { color: 'var(--og-label-2)' }}
        >
          1 serving ({parseFloat(sG) || 0} g)
        </button>
        <button
          type="button"
          onClick={() => handleBasisSwitch('100')}
          className="flex-1 py-1.5 rounded-full transition"
          style={basis === '100' ? { background: 'var(--og-surface-2)', color: 'var(--og-label)' } : { color: 'var(--og-label-2)' }}
        >
          100 g
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {MACRO.map(([k, label, unit]) => (
          <label key={k} className="space-y-1">
            <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
              {label} <span className="opacity-65">{unit}</span>
            </span>
            <input
              className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent tabular-nums"
              inputMode="decimal"
              value={vals[k] ?? ''}
              onChange={(e) => setVal(k, e.target.value)}
            />
          </label>
        ))}
      </div>

      {(['oth', 'vit', 'min'] as const).map((g) => (
        <div key={g} className="border-t pt-2" style={{ borderColor: 'var(--og-sep)' }}>
          <button
            type="button"
            onClick={() => setOpen((o) => ({ ...o, [g]: !o[g] }))}
            className="w-full flex items-center justify-between py-1.5 text-sm font-semibold"
          >
            <span>{GNAME[g]}</span>
            {open[g] ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {open[g] && (
            <div className="grid grid-cols-2 gap-2 pt-2">
              {ORDER[g].map((k) => (
                <label key={k} className="space-y-1">
                  <span className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
                    {META[k].l} <span className="opacity-65">{META[k].u}</span>
                  </span>
                  <input
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs border bg-transparent tabular-nums"
                    inputMode="decimal"
                    value={vals[k] ?? ''}
                    onChange={(e) => setVal(k, e.target.value)}
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      ))}

      {err && (
        <p className="text-xs font-medium" style={{ color: 'var(--og-red)' }}>
          {err}
        </p>
      )}

      <button
        type="button"
        onClick={save}
        className="w-full py-3 rounded-2xl text-sm font-bold transition active:scale-[0.98]"
        style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
      >
        {editing ? 'Save changes' : 'Save food'}
      </button>

      {editing && onDelete && (
        <button
          type="button"
          onClick={() => onDelete(initial as FoodItem)}
          className="w-full py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
          style={{ color: 'var(--og-red)' }}
        >
          <Trash2 className="w-3.5 h-3.5" /> Delete this custom food
        </button>
      )}
    </div>
  )
}
