'use client'

import React, { useEffect, useState } from 'react'
import { Plus, Settings } from 'lucide-react'
import { atOf, todayISO } from '@/lib/nutrition/engine'
import { NutritionProvider } from '@/lib/nutrition/store'
import { DiaryTab, FoodSheetMode } from './DiaryTab'
import { FoodSheet } from './FoodSheet'
import { FuelTab } from './FuelTab'
import { GoalsThemeTab, MeetTab } from './MeetGoalsTabs'
import { NeuroFuelTab } from './NeuroFuelTab'
import { NutrientsTab } from './NutrientsTab'
import { TrendsTab } from './TrendsTab'
import { WaveBackground } from './WaveBackground'

type MainTab = 'today' | 'neuro' | 'fuel' | 'trends' | 'micros' | 'meet' | 'goals'

const TABS: Array<[Exclude<MainTab, 'goals'>, string]> = [
  ['today', 'Diary'],
  ['neuro', 'NeuroFuel'],
  ['fuel', 'Fuel'],
  ['trends', 'Trends'],
  ['micros', 'Nutrients'],
  ['meet', 'Meet'],
]

function NutritionInner() {
  const [tab, setTab] = useState<MainTab>('today')
  const [day, setDay] = useState(todayISO())
  const [sheet, setSheet] = useState<{ open: boolean; mode: FoodSheetMode }>({ open: false, mode: 'search' })

  const openSheet = (mode: FoodSheetMode = 'search') => setSheet({ open: true, mode })

  useEffect(() => {
    let timer = 0
    const refresh = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        ;(window as Window & { LiquidGlassRefraction?: { refresh: () => void } }).LiquidGlassRefraction?.refresh()
      }, 60)
    }
    refresh()
    const observer = new MutationObserver(refresh)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [])

  const dateSubtitle = new Date(atOf(day, '12:00')).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <div className="min-h-screen relative">
      {/* Ambient liquid glass radial backdrop */}
      <div id="og-ground" className="og-ambient" aria-hidden="true" />
      <WaveBackground />

      <main className="relative z-10 max-w-xl mx-auto px-4 pt-5 pb-10">
        {/* Header */}
        <header className="og-chrome sticky top-3 z-30 flex items-center justify-between gap-3 mb-4 px-3 py-3 rounded-[22px]">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">openGym Nutrition</h1>
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{ background: 'var(--og-acc-soft)', color: 'var(--og-acc)' }}
              >
                Glass
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--og-label-2)' }}>
              {dateSubtitle}
            </p>
          </div>
          <button
            onClick={() => setTab(tab === 'goals' ? 'today' : 'goals')}
            aria-label="Goals and Liquid Glass theme"
            className="og-chrome w-11 h-11 rounded-full flex items-center justify-center transition active:scale-95"
            style={
              tab === 'goals'
                ? { background: 'var(--og-acc)', color: 'var(--og-on-acc)' }
                : { color: 'var(--og-label)' }
            }
          >
            <Settings className="w-5 h-5" />
          </button>
        </header>

        {/* Segmented Tab Strip */}
        <nav
          aria-label="Nutrition sections"
          className="og-chrome flex gap-1 p-1 rounded-full mb-4 overflow-x-auto og-no-scrollbar"
        >
          {TABS.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className="flex-1 shrink-0 px-2 py-2 rounded-full text-[11px] sm:text-xs font-semibold transition whitespace-nowrap"
              style={
                tab === k
                  ? {
                      background: 'var(--og-bg-el)',
                      color: 'var(--og-label)',
                      boxShadow: '0 2px 10px rgba(0,0,0,0.25)',
                    }
                  : { color: 'var(--og-label-2)' }
              }
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Active View */}
        {tab === 'today' && <DiaryTab day={day} setDay={setDay} onOpenSheet={openSheet} />}
        {tab === 'neuro' && <NeuroFuelTab />}
        {tab === 'fuel' && <FuelTab onOpenSheet={openSheet} />}
        {tab === 'trends' && <TrendsTab />}
        {tab === 'micros' && <NutrientsTab day={day} />}
        {tab === 'meet' && <MeetTab />}
        {tab === 'goals' && <GoalsThemeTab />}
      </main>

      {/* Floating Action Button */}
      <button
        onClick={() => openSheet('search')}
        aria-label="Add food"
        className="og-chrome og-fab fixed right-5 bottom-6 z-40 w-14 h-14 rounded-full flex items-center justify-center transition active:scale-95"
        style={{
          background: 'var(--og-acc)',
          color: 'var(--og-on-acc)',
          boxShadow: '0 12px 30px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.4)',
        }}
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Multi-Mode Add Food Sheet */}
      {sheet.open && (
        <FoodSheet
          day={day}
          initialMode={sheet.mode}
          onClose={() => setSheet((s) => ({ ...s, open: false }))}
        />
      )}
    </div>
  )
}

export function NutritionApp() {
  return (
    <NutritionProvider>
      <NutritionInner />
    </NutritionProvider>
  )
}
