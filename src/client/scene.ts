export function art(name: string, className = '') {
  return `<img src="art/${name}.png" class="${className}" alt="" draggable="false">`
}

export function figure(portrait: number, seated = false) {
  return art(`${seated ? 'seated' : 'standing'}-${portrait}`, 'figure')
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
