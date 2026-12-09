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
import {art, figure, quayPosition, seatPosition, stat} from './scene.ts'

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

const duskSky = `<div class="sky-decor" aria-hidden="true">${art('prop-sun-setting', 'sun')}${art('prop-cloud-large', 'cloud')}${art('prop-cloud-small', 'cloud far')}${art('prop-birds', 'gull')}</div>`

function menu() {
  edition.textContent = 'DAILY PUZZLE'
  show(
    `<section class="harbor sunset">
      ${duskSky}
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

function positionPassengerHint() {
  const speech = root.querySelector<HTMLElement>('.speech')
  if (!speech) return

  const scene = element('.scene', root).getBoundingClientRect()
  const sprite = element(
    '.scene :is(.seat, .passenger)[aria-pressed="true"] .figure',
    root,
  )
  const rider = sprite.getBoundingClientRect()

  const gap = 6
  const center = (rider.left + rider.right) / 2 - scene.left
  const above = rider.top - scene.top - speech.offsetHeight - gap
  const below = rider.bottom - scene.top + gap
  const maxLeft = scene.width - speech.offsetWidth - gap
  const maxTop = scene.height - speech.offsetHeight - gap
  const preferBelow =
    sprite.closest('.waiting-area') &&
    matchMedia('(max-width: 740px), (orientation: portrait)').matches
  const top = (preferBelow && below <= maxTop) || above < gap ? below : above
  const left = Math.min(center - speech.offsetWidth / 2, maxLeft)

  speech.style.left = `${Math.max(gap, left)}px`
  speech.style.top = `${Math.max(gap, Math.min(top, maxTop))}px`
}

window.addEventListener('resize', positionPassengerHint)
root.addEventListener('scroll', positionPassengerHint, true)
root.addEventListener('load', positionPassengerHint, true)

function tutorialStep() {
  const riders = round.queues[round.shore].map(id => passengerAt(board, id))
  const destination =
    shoreNames[passengerAt(board, round.queues[round.shore][0]).to]
  const waiting = riders.filter(rider => !deck.includes(rider.id))
  const boarding = waiting.find(rider => rider.id === selected)
  const seatGuide = {
    Aisle: 'an empty aisle seat in the lower row',
    Window: 'an empty window seat in the upper row',
    Kiosk: 'either seat at the right end, beside the striped kiosk',
    Friend: 'any empty seat',
  }
  if (boarding) {
    return {
      hint: `Tap ${seatGuide[boarding.preference]} to seat ${boarding.name}.`,
      ready: false,
    }
  }
  const next = waiting[0]
  if (next) {
    const hint =
      riders.length > 1
        ? `Ari wants to ride with Nora. Tap ${next.name} on the dock to board ${waiting.length === 1 ? 'the other friend' : 'the first friend'}.`
        : `Tap ${next.name} under the ${destination} sign to see the seat request.`
    return {hint, ready: false}
  }
  const misplaced = riders.find(
    rider => !preferenceMet(rider, deck.indexOf(rider.id), deck),
  )
  if (misplaced) {
    if (selected !== null && selected !== misplaced.id) {
      return {
        hint: `Tap ${passengerAt(board, selected).name} again to deselect, then move ${misplaced.name}.`,
        ready: false,
      }
    }
    const action =
      selected === misplaced.id
        ? 'Now tap'
        : `Tap ${misplaced.name} on the ferry, then tap`
    return {hint: `${action} ${seatGuide[misplaced.preference]}.`, ready: false}
  }
  if (shoreNames[target] !== destination) {
    return {
      hint: `Tap the ${destination} dock sign or use the destination arrows to choose ${destination}.`,
      ready: false,
    }
  }
  const action = round.sailed + 1 === board.departures ? 'Last ferry' : 'Sail'
  const tip =
    riders.length === 1
      ? 'The check mark means this rider will tip $3 at drop-off.'
      : 'Both requests are met. Friends can sit anywhere on the same ferry.'
  return {hint: `${tip} Tap ${action} to ${destination}.`, ready: true}
}

function ferryHour() {
  const startHour = practice ? 18 - board.departures : 6
  return startHour + round.sailed
}

function renderPlay(focus?: string, boardedSeat?: number) {
  edition.textContent = practice ? 'TUTORIAL' : `PUZZLE #${puzzleNumber(day)}`
  const waiting = round.queues[round.shore].filter(id => !deck.includes(id))
  const destinations = shores.filter(shore => shore !== round.shore)
  const portCount = destinations.reduce(
    (total, shore) => total + round.queues[shore].length,
    0,
  )
  const daylight = round.sailed / board.departures
  const hour = ferryHour()
  const time = `${hour % 12 || 12}:00 ${hour < 12 ? 'AM' : 'PM'}`
  const lastRide = round.sailed + 1 === board.departures
  const boarding = selected !== null && waiting.includes(selected)
  const seatingChanged = deck.some(
    (id, index) => id !== (round.deck[index]?.id ?? null),
  )
  const step = practice ? tutorialStep() : undefined
  const canReturn =
    selected !== null &&
    deck.includes(selected) &&
    !round.deck.some(rider => rider?.id === selected)
  const canSail = step?.ready ?? true
  show(
    `<section class="play${practice ? ' training' : ''}" aria-label="Ferry crossing">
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
      <svg class="quay-planks" aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="xMinYMin slice">
        <defs>
          <pattern id="quay-plank-tile" patternUnits="userSpaceOnUse" width="180" height="45" viewBox="12 51 408 102">
            <image href="art/planks.png" width="432" height="214"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#quay-plank-tile)"/>
      </svg>
      <div class="dock-railing" aria-hidden="true">
        <div class="dock-rail back">${'<span></span>'.repeat(6)}</div>
        <div class="dock-rail left">${'<span></span>'.repeat(3)}</div>
        <div class="dock-rail right">${'<span></span>'.repeat(3)}</div>
      </div><div class="lanes">${destinations
        .map(shore => {
          const riders = round.queues[round.shore]
            .map(id => passengerAt(board, id))
            .filter(r => r.to === shore)
          const name = shoreNames[shore]
          return `<section class="lane" aria-label="${name} queue"><button class="signpost" id="signpost-${shore}" data-action="target" data-value="${shore}" aria-label="Set destination to ${name}" aria-pressed="${target === shore}"><span>${name}</span></button>
          <div class="waiting-area">${riders.map((r, spot) => deck.includes(r.id) ? '' : `<button class="passenger" style="${quayPosition(spot)}" id="rider-${r.id}" data-action="rider" data-value="${r.id}" aria-label="${riderLabel(r)}" aria-pressed="${selected === r.id}">${figure(r.portrait)}</button>`).join('')}</div></section>`
        })
        .join('')}</div></div>
      ${selected !== null ? `<aside class="speech panel" role="status"><div>Gets off at ${shoreNames[passengerAt(board, selected).to]}</div><div>${wishIcon(passengerAt(board, selected))} ${wish(passengerAt(board, selected))}</div></aside>` : ''}
      <div class="action-bar"><button id="ports" data-action="ports" aria-haspopup="dialog" aria-controls="ports-forecast" aria-label="Ports, ${portCount} waiting across both other ports"><span>Ports</span><span class="ports-count">${portCount}</span></button>
      ${canReturn ? '<button class="return" data-action="return" aria-label="Return rider to the quay" title="Return rider to the quay">↩</button>' : ''}
      <button class="primary" id="sail" data-action="sail" ${canSail ? '' : 'disabled'}>${art('icon-play')}${lastRide ? 'Last ferry' : 'Sail'} to ${shoreNames[target]}</button></div>
    </div>

    ${step ? `<aside class="lesson" aria-label="Tutorial guidance"><strong>Tutorial &middot; Crossing ${round.sailed + 1} of ${board.departures}</strong><p class="hint" role="status">${step.hint}</p></aside>` : `<p class="sr-only hint" role="status">${feedback || 'Tap a passenger, then a seat. Tap two seats to move or swap.'}</p>`}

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
  positionPassengerHint()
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
    `<section class="harbor result">
      ${duskSky}
      <div class="result-layout">
        <div class="result-card">
          <header class="result-heading">
            <p>${practice ? 'Tutorial complete' : `${String(ferryHour()).padStart(2, '0')}:00 · Ferry service closed`}</p>
            <h1 tabindex="-1">${art('icon-coin')}<span class="sr-only">Total earned </span>$${round.coins}</h1>
          </header>
          <dl class="result-stats">
            <div><dt>Passengers delivered</dt><dd>${round.delivered}</dd></div>
            <div><dt>Tips earned</dt><dd>$${round.tips}</dd></div>
          </dl>
          ${practice ? '<p>Each drop-off pays $5, plus a $3 tip if the rider’s request was met on any crossing. Riders stay aboard until their stop. In the daily puzzle, check the other ports to plan your 12 crossings before dusk.</p>' : ''}
          ${practice ? '' : '<p id="save-status" role="status"></p>'}
          <div class="result-actions">
            <button class="primary" data-action="replay">${practice ? 'Play Today' : 'Play again'}</button>
            <button data-action="home">Main menu</button>
          </div>
          ${
            practice
              ? ''
              : `<div class="share">
                <label for="share-text">Share your score</label>
                <div class="share-row">
                  <input id="share-text" readonly value="${shareText(day, round.coins)}">
                  <button data-action="copy"><span class="copy-check" aria-hidden="true">✓</span>Copy score</button>
                </div>
                ${profile.signedIn ? '<button data-action="comment" disabled>Post best score as a comment</button>' : ''}
                <p id="share-status" role="status"></p>
              </div>`
          }
        </div>
        ${art('ferry-exterior', 'result-ferry')}
      </div>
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

function showScorePage(title: string, content: string) {
  show(
    `<section class="score-page">
      <div class="score-card">
        <header class="score-heading">
          <h1 tabindex="-1">${title}</h1>
          <button class="score-back" data-action="home">← Main menu</button>
        </header>
        ${content}
      </div>
    </section>`,
    'h1',
  )
}

function week() {
  const today = utcDay(correctedTime())
  const weekday = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    timeZone: 'UTC',
  })
  showScorePage(
    'This Week',
    `<p class="score-row">Week total <strong>$${profile.weekly}</strong></p>
    <ul class="week-days" role="list">${playableDays(today)
      .map(date => {
        const best = profile.best[date]
        return `<li><button class="score-row" data-action="day" data-value="${date}">
          <span>${date === today ? 'Today' : weekday.format(new Date(date))}<small>Puzzle #${puzzleNumber(date)}</small></span>
          <strong>${best === undefined ? 'Play' : `$${best}`}</strong>
        </button></li>`
      })
      .join('')}</ul>`,
  )
}

async function leaderboard() {
  showScorePage(
    'Leaderboard',
    '<p id="rankings-status" role="status">Loading scores…</p><div id="rankings" hidden></div>',
  )
  const rankings = element('#rankings', root)
  const status = element('#rankings-status', root)
  try {
    const {daily, weekly} = local
      ? {daily: [previewScore('daily')], weekly: [previewScore('weekly')]}
      : await request<{daily: Ranking[]; weekly: Ranking[]}>('/api/leaderboard')
    for (const {title, entries} of [
      {title: 'Today', entries: daily},
      {title: 'This Week', entries: weekly},
    ]) {
      const section = document.createElement('section')
      section.className = 'ranking-group'
      section.innerHTML = `<h2>${title}</h2>${entries.length ? '<ol></ol>' : '<p>No scores yet.</p>'}`
      for (const entry of entries) {
        const item = document.createElement('li')
        item.innerHTML =
          '<div class="score-row"><span></span><strong></strong></div>'
        element('span', item).textContent = entry.name
        element('strong', item).textContent = `$${entry.score}`
        element('ol', section).append(item)
      }
      rankings.append(section)
    }
    rankings.hidden = false
    status.className = 'sr-only'
    status.textContent = 'Rankings loaded.'
  } catch {
    status.textContent = 'Could not load rankings.'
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
    case 'home':
      menu()
      element<HTMLButtonElement>('[data-action="today"]', root).focus()
      break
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
        button.dataset.copied = 'true'
        button.setAttribute('aria-label', 'Copy score (copied)')
      } catch {
        delete button.dataset.copied
        button.removeAttribute('aria-label')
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
