import type {Board, Preference, Shore} from './puzzle.ts'
import {crossings, shores} from './puzzle.ts'

const launch = '2026-12-08'
const dayMs = 86_400_000
const names = [
  'Ada',
  'Milo',
  'Lena',
  'Ivo',
  'Nora',
  'Ari',
  'Sami',
  'Jules',
  'Remy',
  'Mira',
  'Finn',
  'Pia',
  'Esme',
  'Otto',
  'Nico',
  'Luca',
  'Rae',
  'Bea',
  'Kit',
  'Rumi',
  'Tess',
  'Nell',
  'Sol',
  'Alba',
  'Eli',
  'Zoe',
  'Uma',
  'Mina',
  'Bo',
  'Faye',
  'June',
  'Ash',
  'Iris',
  'Ayla',
  'Cleo',
  'Dara',
  'Eden',
  'Hugo',
  'Juno',
  'Lina',
  'Mae',
  'Orla',
  'Rory',
  'Theo',
  'Vera',
  'Asha',
  'Ben',
  'Cora',
  'Dani',
  'Ezra',
  'Fern',
  'Gus',
  'Hana',
  'Ida',
  'Jay',
  'Kai',
  'Liv',
  'Mona',
  'Noel',
  'Omar',
  'Paz',
  'Quinn',
  'Rosa',
  'Sage',
  'Tao',
  'Uri',
  'Val',
  'Wren',
  'Yara',
  'Zara',
  'Leon',
  'Ines',
  'Abel',
  'Alma',
  'Anya',
  'Axel',
  'Bram',
  'Cai',
  'Cass',
  'Dale',
  'Davi',
  'Drew',
  'Earl',
  'Etta',
  'Evan',
  'Fleur',
  'Gail',
  'Glen',
  'Hope',
  'Ivan',
  'Jade',
  'Joel',
  'Kaiya',
  'Lars',
  'Leia',
  'Lyle',
  'Mari',
  'Neve',
  'Noelani',
  'Opal',
  'Paco',
  'Reed',
  'Rosaura',
  'Seth',
  'Tara',
  'Teo',
  'Wynn',
  'Yves',
]

export const utcDay = (date = new Date()) => date.toISOString().slice(0, 10)
export const puzzleNumber = (day: string) =>
  (Date.parse(day) - Date.parse(launch)) / dayMs + 1
export const shareText = (day: string, coins: number) =>
  `Dock by Dusk #${puzzleNumber(day)} · $${coins}`

export function weekStart(day: string) {
  const date = new Date(day)
  return utcDay(new Date(+date - ((date.getUTCDay() + 6) % 7) * dayMs))
}

export function playableDays(today: string) {
  const start = Math.max(Date.parse(weekStart(today)), Date.parse(launch))
  const days: string[] = []
  for (let time = Date.parse(today); time >= start; time -= dayMs) {
    days.push(utcDay(new Date(time)))
  }
  return days
}

function seeded(day: string) {
  let seed = 2166136261
  for (const character of day)
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619)
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let value = Math.imul(seed ^ (seed >>> 15), seed | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export function dailyBoard(day: string): Board {
  const random = seeded(day)
  const pick = <T>(items: readonly T[]) => {
    const item = items[Math.floor(random() * items.length)]
    if (item === undefined) throw new Error('Empty selection')
    return item
  }
  const remaining = [...names]
  const initial: number[][] = []
  const board: Board = {
    start: pick(shores),
    departures: crossings,
    passengers: [],
    waves: [initial],
  }
  const totals = {A: 0, B: 0, C: 0}
  const crowded = pick(shores)
  const popular = pick(['Window', 'Aisle'] as const)
  function add(from: Shore, preference: Preference, friend?: number) {
    const id = board.passengers.length
    const name = pick(remaining)
    remaining.splice(remaining.indexOf(name), 1)
    board.passengers.push({
      id,
      name,
      from,
      to: pick(shores.filter(shore => shore !== from)),
      preference,
      friend,
      portrait: Math.floor(random() * 16),
    })
    totals[from]++
    return id
  }
  function group(shore: Shore, space: number) {
    const roll = random()
    if (space >= 2 && roll < 0.28) {
      const id = board.passengers.length
      return [
        add(shore, 'Friend', id + 1),
        add(shore, pick(['Window', 'Aisle', 'Kiosk'])),
      ]
    }
    const pref =
      shore === crowded && random() < 0.33
        ? popular
        : pick([
            'Window',
            'Aisle',
            'Window',
            'Aisle',
            'Window',
            'Aisle',
            'Kiosk',
            'Kiosk',
          ] as const)
    return [add(shore, pref)]
  }
  for (const shore of shores) {
    for (let left = 8; left > 0; ) {
      const batch = group(shore, left)
      initial.push(batch)
      left -= batch.length
    }
  }
  for (let crossing = 1; crossing <= board.departures; crossing++) {
    const wave: number[][] = []
    const arrivals = random() < 0.5 ? 6 : 7
    for (let left = arrivals; left > 0; ) {
      const least = Math.min(...Object.values(totals))
      const batch = group(
        pick(shores.filter(shore => totals[shore] <= least + 1)),
        left,
      )
      wave.push(batch)
      left -= batch.length
    }
    board.waves.push(wave)
  }
  return board
}

export const tutorial: Board = {
  start: 'A',
  departures: 4,
  passengers: [
    {id: 0, name: 'Ada', from: 'A', to: 'B', preference: 'Aisle', portrait: 1},
    {
      id: 1,
      name: 'Milo',
      from: 'B',
      to: 'C',
      preference: 'Window',
      portrait: 3,
    },
    {id: 2, name: 'Pia', from: 'C', to: 'A', preference: 'Kiosk', portrait: 6},
    {
      id: 3,
      name: 'Ari',
      from: 'A',
      to: 'B',
      preference: 'Friend',
      friend: 4,
      portrait: 8,
    },
    {
      id: 4,
      name: 'Nora',
      from: 'A',
      to: 'B',
      preference: 'Aisle',
      portrait: 10,
    },
  ],
  waves: [[[0]], [[1]], [[2]], [[3, 4]], []],
}
