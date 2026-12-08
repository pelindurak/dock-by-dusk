import {
  dailyBoard,
  playableDays,
  puzzleNumber,
  shareText,
  tutorial,
  utcDay,
} from '../shared/daily.ts'
import type {Board, Move, Passenger, Round, Shore} from '../shared/puzzle.ts'
import {
  arrive,
  passengerAt,
  preferenceMet,
  queueCap,
  sail,
  seats,
  shores,
  start,
} from '../shared/puzzle.ts'
import {art, figure, seatPosition, stat} from './scene.ts'

const shoreNames: Record<Shore, string> = {
  A: 'Ashwake',
  B: 'Brinewick',
  C: 'Cinderfin',
}

type Profile = {
  now: string
  signedIn: boolean
  weekly: number
  best: Record<string, number>
}
type Ranking = {name: string; score: number}
function element<T extends Element = HTMLElement>(
  selector: string,
  parent: ParentNode = document,
) {
  const match = parent.querySelector<T>(selector)
  if (!match) throw new Error(`Missing element ${selector}`)
  return match
}

const root = element<HTMLDivElement>('#game')
const edition = element('#edition')

const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
let profile: Profile = {
  now: new Date().toISOString(),
  signedIn: false,
  weekly: 0,
  best: {},
}
let clockOffset = 0
let day = utcDay()
let board: Board
let round: Round
let practice = false
let log: Move[]
let deck: Move['deck']
let selected: number | null
let target: Shore
let feedback = ''
let submission: Promise<void> | undefined

function correctedTime() {
  return new Date(Date.now() + clockOffset)
}

async function request<T>(path: string, payload?: unknown): Promise<T> {
  const response = await fetch(path, {
    signal: AbortSignal.timeout(9000),
    ...(payload === undefined
      ? {}
      : {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(payload),
        }),
  })
  if (!response.ok) throw new Error('Request failed')
  return response.json()
}

function show(html: string, focus?: string) {
  root.innerHTML = html
  if (focus) root.querySelector<HTMLElement>(focus)?.focus()
}

function updateClock() {
  const countdown = root.querySelector('#countdown')
  if (!countdown) return
  const now = correctedTime()
  const seconds = Math.max(
    0,
    Math.ceil((Date.parse(utcDay(now)) + 86400000 - +now) / 1000),
  )
  countdown.textContent = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map(value => String(value).padStart(2, '0'))
    .join(':')
}

function menu() {
  edition.textContent = 'DAILY PUZZLE'
  show(
    `<section class="harbor sunset">
      <div class="sky-decor" aria-hidden="true">${art('prop-sun-setting', 'sun')}${art('prop-cloud-large', 'cloud')}${art('prop-cloud-small', 'cloud far')}${art('prop-birds', 'gull')}</div>
      <div class="menu-column">
        <h1 class="sign">DOCK BY DUSK</h1>
        <div class="menu-actions">
          <button class="primary" data-action="today">${art('icon-play')}Play Today</button>
          <button data-action="tutorial">Tutorial</button>
          <button data-action="week">This Week</button>
          <button data-action="leaderboard">Leaderboard</button>
        </div>
        <div class="menu-stats">${stat('Next puzzle', '<span id="countdown"></span>', 'icon-sunrise')}${stat('Week total', String(profile.weekly), 'icon-coin')}</div>
      </div>
    </section>`,
  )
  updateClock()
}

function begin(date: string, training = false) {
  day = date
  practice = training
  board = training ? tutorial : dailyBoard(day)
  round = start(board)
  log = []
  feedback = ''
  submission = undefined
  resetDock()
  renderPlay('h1')
}

function resetDock() {
  resetSeating()
  target = round.shore === 'A' ? 'B' : 'A'
}

function resetSeating() {
  deck = round.deck.map(rider => rider?.id ?? null)
  selected = null
}

function riderLabel(rider: Passenger) {
  return `${rider.name}, ${wish(rider)}, gets off at ${shoreNames[rider.to]}`
}

function wish(rider: Passenger) {
  switch (rider.preference) {
    case 'Window':
      return 'Wants a window seat'
    case 'Aisle':
      return 'Wants an aisle seat'
    case 'Kiosk':
      return 'Wants to sit by the snack kiosk'
    case 'Friend':
      return `Wants to ride with ${passengerAt(board, rider.friend).name}`
  }
}

function wishIcon(rider: Passenger) {
  if (rider.preference === 'Window')
    return '<span class="wish-icon window-icon" aria-hidden="true"></span>'
  if (rider.preference === 'Kiosk')
    return '<span class="wish-icon kiosk-icon" aria-hidden="true"></span>'
  return rider.preference === 'Friend' ? '♥' : '↔'
}

const lessons = [
  `Tap Ada, then an empty seat. Select ${shoreNames.B} and sail. Each crossing advances the clock toward dusk.`,
  `Milo wants a window. Seat him in the window row, then sail to ${shoreNames.C}.`,
  `Pia wants the snack kiosk. Seat her next to the kiosk and sail to ${shoreNames.A}.`,
  `Ari wants to ride with Nora. Put both aboard, then sail to ${shoreNames.B}.`,
]
const tutorialRoute: Shore[] = ['B', 'C', 'A', 'B']

function renderPlay(focus?: string, boardedSeat?: number) {
  edition.textContent = practice ? 'TUTORIAL' : `PUZZLE #${puzzleNumber(day)}`
  const waiting = round.queues[round.shore].filter(id => !deck.includes(id))
  const destinations = shores.filter(shore => shore !== round.shore)
  const portCount = destinations.reduce(
    (total, shore) => total + round.queues[shore].length,
    0,
  )
  const daylight = round.sailed / board.departures
  const minutes = 360 + Math.round(720 * daylight)
  const hour = Math.floor(minutes / 60)
  const time = `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`
  const lastRide = round.sailed + 1 === board.departures
  const boarding = selected !== null && waiting.includes(selected)
  const seatingChanged = deck.some(
    (id, index) => id !== (round.deck[index]?.id ?? null),
  )
  const hint = practice
    ? lessons[round.sailed]
    : 'Tap a passenger, then a seat. Tap two seats to move or swap.'
  const canReturn =
    selected !== null &&
    deck.includes(selected) &&
    !round.deck.some(rider => rider?.id === selected)
  const canSail =
    target &&
    (!practice ||
      (target === tutorialRoute[round.sailed] &&
        (board.waves[round.sailed]?.[0] ?? []).every(
          id =>
            deck.includes(id) &&
            (round.sailed === 0 ||
              preferenceMet(passengerAt(board, id), deck.indexOf(id), deck)),
        )))
  show(
    `<section class="play" aria-label="Ferry crossing">
    <h1 tabindex="-1" class="sr-only">Crossing ${round.sailed + 1} of ${board.departures}, ${time}${lastRide ? ', last ferry' : ''}</h1>
    <div class="harbor scene phase-${Math.round(daylight * 4)}">
      <div class="horizon" aria-hidden="true">${art('prop-cloud-large', 'cloud')}</div>
      <div class="stats">${stat('Time', time, 'icon-sunrise')}${stat('Coins', String(round.coins), 'icon-coin')}${stat('Now at', shoreNames[round.shore], 'icon-map-pin')}
        ${seatingChanged ? '<button class="reset-seating primary" data-action="reset-seating">Reset</button>' : ''}
      </div>
      <nav class="destination" aria-label="Choose a destination"><strong>Next destination</strong>
        <button id="previous-shore" data-action="target" data-value="${destinations.find(s => s !== target)}" aria-label="Previous destination"></button>
        <output aria-live="polite">${shoreNames[target]}</output>
        <button id="next-shore" data-action="target" data-value="${destinations.find(s => s !== target)}" aria-label="Next destination"></button>
      </nav>
      <aside class="port-overview" aria-label="Waiting at other ports">${destinations.map(forecast).join('')}</aside>
      <section class="boat" aria-label="Ferry deck">
        ${deck
          .map((id, i) => {
            const rider = id === null ? undefined : passengerAt(board, id)
            const met = rider && preferenceMet(rider, i, deck)
            return `<button class="seat${!rider && boarding ? ' available' : ''}${i === boardedSeat ? ' boarded' : ''}" id="seat-${i}" data-action="seat" data-value="${i}" style="${seatPosition(i)}" aria-label="${seats[i]}, ${i % 2 ? 'aisle' : 'window'} seat, ${rider ? riderLabel(rider) + (met ? ', preference met' : ', preference unmet') : 'empty'}" aria-pressed="${id !== null && selected === id}">
            ${rider ? `${figure(rider.portrait, true)}<span class="badge ${met ? 'met' : ''}" aria-hidden="true">${met ? '✓' : wishIcon(rider)}</span>` : ''}</button>`
          })
          .join('')}
      </section>
      <div class="quay">
      <div class="dock-railing" aria-hidden="true">
        <div class="dock-rail back">${'<span></span>'.repeat(6)}</div>
        <div class="dock-rail left">${'<span></span>'.repeat(3)}</div>
        <div class="dock-rail right">${'<span></span>'.repeat(3)}</div>
      </div><div class="lanes">${destinations
        .map(shore => {
          const riders = waiting
            .map(id => passengerAt(board, id))
            .filter(r => r.to === shore)
          const name = shoreNames[shore]
          return `<section class="lane" aria-label="${name} queue"><button class="signpost" id="signpost-${shore}" data-action="target" data-value="${shore}" aria-label="Set destination to ${name}" aria-pressed="${target === shore}"><span>${name}</span></button>
          <div class="queue">${riders.map(r => `<button class="passenger" id="rider-${r.id}" data-action="rider" data-value="${r.id}" aria-label="${riderLabel(r)}" aria-pressed="${selected === r.id}">${figure(r.portrait)}</button>`).join('')}</div></section>`
        })
        .join('')}</div></div>
      ${selected !== null ? `<aside class="speech panel ${deck.includes(selected) ? 'aboard' : 'ashore'}" role="status"><div>Gets off at ${shoreNames[passengerAt(board, selected).to]}</div><div>${wishIcon(passengerAt(board, selected))} ${wish(passengerAt(board, selected))}</div></aside>` : ''}
    <p class="${practice ? 'lesson' : 'sr-only'} hint" role="status">${practice ? hint : feedback || hint}</p>
      <div class="action-bar"><button id="ports" data-action="ports" aria-haspopup="dialog" aria-controls="ports-forecast" aria-label="Ports, ${portCount} waiting across both other ports"><span>Ports</span><span class="ports-count">${portCount}</span></button>
      ${canReturn ? '<button class="return" data-action="return" aria-label="Return rider to the quay" title="Return rider to the quay">↩</button>' : ''}
      <button class="primary" id="sail" data-action="sail" ${canSail ? '' : 'disabled'}>${art('icon-play')}${lastRide ? 'Last ferry' : 'Sail'} to ${shoreNames[target]}</button></div>
    </div>

    <dialog class="ports-sheet" id="ports-forecast" aria-labelledby="ports-heading" aria-describedby="ports-legend">
      <header class="ports-heading">
        <div><h2 id="ports-heading">Waiting at other ports</h2>
        <p id="ports-legend">Letters show where each person is going</p></div>
        <form method="dialog"><button aria-label="Close ports" autofocus>&times;</button></form>
      </header>
      <div class="ports-grid">${destinations.map(forecast).join('')}</div>
    </dialog>
  </section>`,
    focus,
  )
}

function forecast(shore: Shore) {
  const waiting = round.queues[shore]
  const nextQueues = {
    A: [...round.queues.A],
    B: [...round.queues.B],
    C: [...round.queues.C],
  }
  arrive(board, nextQueues, round.sailed + 1)
  const arrivals = [1, 2]
    .map(offset => {
      const ride = round.sailed + offset
      if (ride >= board.departures) return ''
      const count =
        offset === 1
          ? nextQueues[shore].length - waiting.length
          : (board.waves[ride] ?? [])
              .flat()
              .filter(id => passengerAt(board, id).from === shore).length
      const label = offset === 1 ? 'Next ride' : 'Scheduled after'
      return `<span class="port-arrival${count ? ' has-arrivals' : ''}">${label} +${count}</span>`
    })
    .join('')
  return `<section class="port-card">
    <header><h3>${shoreNames[shore]}</h3><span>${waiting.length} waiting now</span></header>
    <div class="port-portraits">
      ${waiting.map(forecastRider).join('')}
      ${'<span class="port-portrait" aria-hidden="true"></span>'.repeat(queueCap - waiting.length)}
    </div>
    ${arrivals ? `<div class="port-arrivals"><span>New arrivals</span>${arrivals}</div>` : ''}
  </section>`
}

function forecastRider(id: number) {
  const rider = passengerAt(board, id)
  const label = riderLabel(rider)
  return `<span class="port-portrait" role="img" aria-label="${label}" title="${label}">
    ${figure(rider.portrait)}<span class="port-letter" aria-hidden="true">${rider.to}</span>
  </span>`
}

function chooseSeat(index: number) {
  const occupant = deck[index] ?? null
  let boarded = false
  if (selected === null || selected === occupant) {
    selected = selected === null ? occupant : null
  } else {
    const oldSeat = deck.indexOf(selected)
    if (oldSeat < 0 && occupant !== null) {
      feedback = 'Choose an empty seat to board.'
      renderPlay(`#seat-${index}`)
      return
    }
    if (oldSeat >= 0) deck[oldSeat] = occupant
    boarded = oldSeat < 0
    if (boarded)
      feedback = `${passengerAt(board, selected).name} boarded at ${seats[index]}.`
    deck[index] = selected
    selected = null
  }
  if (!boarded) feedback = ''
  renderPlay(`#seat-${index}`, boarded ? index : undefined)
}

async function cross() {
  if (!target) return
  const move: Move = {to: target, deck: [...deck]}
  const previous = round
  const stage = element('.play', root)
  if (stage.dataset.sailing) return
  stage.dataset.sailing = 'true'
  stage.querySelectorAll('button').forEach(button => {
    button.disabled = true
  })
  element('.hint', stage).textContent = `Sailing to ${shoreNames[move.to]}…`
  if (window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) {
    await new Promise(resolve => setTimeout(resolve, 460))
  }
  if (!stage.isConnected) return
  round = sail(board, round, move)
  log.push(move)
  resetDock()
  feedback = `Arrived at ${shoreNames[round.shore]}. +$${round.coins - previous.coins}.`
  if (round.sailed < board.departures) renderPlay('h1')
  else result()
}

function result() {
  show(
    `<section class="result"><h1 tabindex="-1">$${round.coins}</h1>
    <p>Dusk · 18:00 · Ferry service closed</p>
    <p>${round.delivered} delivered · $${round.tips} in tips</p>
    ${practice ? '' : '<p id="save-status" role="status"></p>'}
    <button class="primary" data-action="replay">${practice ? 'Play Today' : 'Play again'}</button>
    ${
      practice
        ? ''
        : `<div class="share"><label for="share-text">Share your score</label>
      <input id="share-text" readonly value="${shareText(day, round.coins)}">
      <button data-action="copy">Copy score</button>
      ${profile.signedIn ? '<button data-action="comment" disabled>Post best score as a comment</button>' : ''}
    </div><p id="share-status" role="status"></p>`
    }
  </section>`,
    'h1',
  )
  if (!practice) save()
}

function save() {
  const status = element('#save-status', root)
  if (local) {
    const best = profile.best[day] ?? 0
    profile.best[day] = Math.max(best, round.coins)
    profile.weekly += (profile.best[day] ?? 0) - best
    status.textContent = `Personal best: $${profile.best[day]}`
    return
  }
  if (!profile.signedIn) {
    status.textContent = 'Sign in to Reddit to rank your scores.'
    return
  }
  status.textContent = 'Saving score…'
  const comment = element<HTMLButtonElement>('[data-action="comment"]', root)
  const playedDay = day
  submission = request<Profile>('/api/attempt', {day, moves: log})
    .then(updated => {
      profile = updated
      status.textContent = `Personal best: $${updated.best[playedDay]}`
      comment.disabled = false
    })
    .catch(() => {
      status.textContent =
        'Could not save your score. The puzzle may have closed.'
      const retry = document.createElement('button')
      retry.textContent = 'Retry save'
      retry.onclick = save
      status.append(' ', retry)
    })
}

function week() {
  const today = utcDay(correctedTime())
  show(
    `<section class="menu"><h1 tabindex="-1">This Week</h1><p>$${profile.weekly} this week</p>
    ${playableDays(today)
      .map(
        date => `<button data-action="day" data-value="${date}">
      ${date === today ? 'Today' : new Intl.DateTimeFormat('en', {weekday: 'long', timeZone: 'UTC'}).format(new Date(date))}
      · #${puzzleNumber(date)} · ${profile.best[date] === undefined ? 'Play' : `$${profile.best[date]}`}</button>`,
      )
      .join('')}
    </section>`,
    'h1',
  )
}

async function leaderboard() {
  show(
    '<section class="menu"><h1 tabindex="-1">Leaderboard</h1><div id="rankings" role="status">Loading scores…</div></section>',
    'h1',
  )
  const rankings = element('#rankings', root)
  try {
    const rows = local
      ? {daily: [previewScore('daily')], weekly: [previewScore('weekly')]}
      : await request<{daily: Ranking[]; weekly: Ranking[]}>('/api/leaderboard')
    rankings.innerHTML = Object.entries(rows)
      .map(
        ([period, entries]) =>
          `<h2>${period === 'daily' ? 'Today' : 'This Week'}</h2>${
            entries.length
              ? `<ol>${entries.map(entry => `<li><span class="rank-name"></span> <strong>$${entry.score}</strong></li>`).join('')}</ol>`
              : '<p>No scores yet.</p>'
          }`,
      )
      .join('')
    rankings.querySelectorAll('.rank-name').forEach((name, index) => {
      name.textContent = [...rows.daily, ...rows.weekly][index]?.name ?? ''
    })
  } catch {
    rankings.textContent = 'Could not load rankings.'
  }
}

function previewScore(period: 'daily' | 'weekly') {
  return {
    name: 'Local player',
    score: period === 'daily' ? (profile.best[utcDay()] ?? 0) : profile.weekly,
  }
}

root.addEventListener('click', async event => {
  const button = (event.target as Element).closest<HTMLButtonElement>(
    'button[data-action]',
  )
  if (!button) return
  const value = button.dataset.value ?? ''
  switch (button.dataset.action) {
    case 'today':
      begin(utcDay(correctedTime()))
      break
    case 'day':
      begin(value)
      break
    case 'tutorial':
      begin(utcDay(correctedTime()), true)
      break
    case 'replay':
      begin(practice ? utcDay(correctedTime()) : day)
      break
    case 'week':
      week()
      break
    case 'leaderboard':
      void leaderboard()
      break
    case 'seat':
      chooseSeat(Number(value))
      break
    case 'rider':
      selected = selected === Number(value) ? null : Number(value)
      feedback = ''
      renderPlay(`#${button.id}`)
      break
    case 'target':
      target = value as Shore
      renderPlay(`#${button.id}`)
      break
    case 'sail':
      await cross()
      break
    case 'return': {
      const id = selected
      if (id === null) return
      deck[deck.indexOf(id)] = null
      selected = null
      feedback = 'Passenger returned to the queue.'
      renderPlay(`#rider-${id}`)
      break
    }
    case 'reset-seating':
      resetSeating()
      feedback = 'Seating reset.'
      renderPlay('.seat')
      break
    case 'ports':
      element<HTMLDialogElement>('#ports-forecast', root).showModal()
      break
    case 'copy': {
      const field = element<HTMLInputElement>('#share-text', root)
      try {
        await navigator.clipboard.writeText(field.value)
        element('#share-status', root).textContent = 'Score copied.'
      } catch {
        field.focus()
        field.select()
      }
      break
    }
    case 'comment': {
      const status = element('#share-status', root)
      button.disabled = true
      await submission
      try {
        await request('/api/comment', {day})
        status.textContent = 'Best score posted.'
      } catch {
        status.textContent = 'Could not post your score.'
        button.disabled = false
      }
      break
    }
  }
})

element('#home').addEventListener('click', menu)
if (!local) {
  try {
    profile = await request<Profile>('/api/profile')
    clockOffset = Date.parse(profile.now) - Date.now()
  } catch {
    profile.signedIn = false
  }
}
root.setAttribute('aria-busy', 'false')
menu()
setInterval(updateClock, 1000)
