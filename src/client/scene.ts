export function art(name: string, className = '') {
  return `<img src="art/${name}.png" class="${className}" alt="" draggable="false">`
}

export function figure(portrait: number, seated = false) {
  return art(`${seated ? 'seated' : 'standing'}-${portrait}`, 'figure')
}

// Fill alternating spots across the quay before filling the gaps between them.
const quaySpots = [
  [49, 24],
  [32, 70],
  [88, 21],
  [70, 76],
  [9, 28],
  [51, 78],
  [29, 20],
  [90, 70],
  [69, 28],
  [11, 76],
] as const

export function quayPosition(index: number) {
  const spot = quaySpots[index]
  if (!spot) throw new Error('No waiting spot on the quay')
  return `left:${spot[0]}%;top:${spot[1]}%`
}

// Align the back row with the windows and the first column with the kiosk.
export function seatPosition(index: number) {
  const aisle = index % 2
  const column = 2 - Math.floor(index / 2)
  return `left:${21 + column * 18 - aisle * 5}%;top:${35.5 + aisle * 7.5}%;z-index:${1 + aisle}`
}

export function stat(label: string, value: string, icon?: string) {
  return `<div class="stat panel">${icon ? art(icon) : ''}<div><small>${label}</small><strong>${value}</strong></div></div>`
}
