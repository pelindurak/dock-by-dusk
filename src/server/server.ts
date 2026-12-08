import type {IncomingMessage, ServerResponse} from 'node:http'
import {context, reddit, redis} from '@devvit/web/server'
import {
  dailyBoard,
  playableDays,
  puzzleNumber,
  shareText,
  utcDay,
  weekStart,
} from '../shared/daily.ts'
import type {Move} from '../shared/puzzle.ts'
import {replay} from '../shared/puzzle.ts'

type Attempt = {score: number; moves: Move[]}
const key = (user: string, day: string) => `lf:v2:best:${user}:${day}`
const totalKey = (user: string, day: string) =>
  `lf:v2:total:${user}:${weekStart(day)}`
const dailyRank = (day: string) => `lf:v2:daily:${day}`
const weeklyRank = (day: string) => `lf:v2:week:${weekStart(day)}`
const tutorialKey = (user: string) => `lf:v2:tutorial:${user}`

function json(res: ServerResponse, data: unknown, status = 200) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(data))
}

async function body(
  req: IncomingMessage,
): Promise<{day?: string; moves?: Move[]}> {
  let raw = ''
  for await (const chunk of req) {
    raw += chunk.toString()
    if (raw.length > 8192) throw new Error('Request too large')
  }
  const value = JSON.parse(raw)
  if (!value || typeof value !== 'object') throw new Error('Invalid request')
  return value
}

function parseAttempt(value: string | null | undefined): Attempt | undefined {
  return value ? JSON.parse(value) : undefined
}

async function profile(now: Date, user?: string) {
  const result = {
    now: now.toISOString(),
    signedIn: Boolean(user),
    seen: false,
    weekly: 0,
    best: {} as Record<string, number>,
  }
  if (!user) return result
  const today = utcDay(now)
  const days = playableDays(today)
  const [seen, total, ...attempts] = await redis.mGet([
    tutorialKey(user),
    totalKey(user, today),
    ...days.map(day => key(user, day)),
  ])
  return {
    ...result,
    seen: seen === '1',
    weekly: Number(total ?? 0),
    best: Object.fromEntries(
      days.flatMap((day, index) => {
        const attempt = parseAttempt(attempts[index])
        return attempt ? [[day, attempt.score]] : []
      }),
    ),
  }
}

function rankScore(coins: number, submitted: Date, period: string) {
  return coins + 1 - (+submitted - Date.parse(period) + 1) / 1_000_000_000
}

async function storeBest(
  user: string,
  name: string,
  day: string,
  received: Date,
  attempt: Attempt,
) {
  const today = utcDay(received)
  const bestKey = key(user, day)
  const weeklyTotal = totalKey(user, today)
  for (let tries = 0; tries < 4; tries++) {
    const transaction = await redis.watch(bestKey, weeklyTotal)
    const [old, total] = await redis.mGet([bestKey, weeklyTotal])
    const previous = parseAttempt(old)
    if (previous && previous.score >= attempt.score) {
      await transaction.unwatch()
      return false
    }
    const weekly = Number(total ?? 0) + attempt.score - (previous?.score ?? 0)
    await transaction.multi()
    await transaction.set(bestKey, JSON.stringify(attempt))
    await transaction.set(weeklyTotal, String(weekly))
    await transaction.zAdd(weeklyRank(today), {
      member: name,
      score: rankScore(weekly, received, weekStart(today)),
    })
    if (day === today) {
      await transaction.zAdd(dailyRank(day), {
        member: name,
        score: rankScore(attempt.score, received, day),
      })
    }
    if ((await transaction.exec()).length > 0) return true
  }
  throw new Error('Concurrent score update')
}

async function rankings(key: string) {
  const entries = await redis.zRange(key, 0, 24, {by: 'rank', reverse: true})
  return entries.map(entry => ({
    name: entry.member,
    score: Math.floor(entry.score),
  }))
}

async function ensureDailyPost(today: string) {
  const postKey = `lf:v2:post:${today}`
  const existing = await redis.get(postKey)
  if (existing) return existing
  const lock = await redis.set(`${postKey}:lock`, '1', {
    nx: true,
    expiration: new Date(Date.now() + 120_000),
  })
  if (!lock) return undefined
  const post = await reddit.submitCustomPost({
    title: `Dock by Dusk #${puzzleNumber(today)} · ${today}`,
    entry: 'default',
  })
  await redis.set(postKey, post.url)
  return post.url
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const now = new Date()
  const today = utcDay(now)
  const path = req.url
  const user = context.userId
  if (req.method === 'GET' && path === '/api/profile')
    return json(res, await profile(now, user))
  if (req.method === 'GET' && path === '/api/leaderboard') {
    const [daily, weekly] = await Promise.all([
      rankings(dailyRank(today)),
      rankings(weeklyRank(today)),
    ])
    return json(res, {daily, weekly})
  }
  if (req.method !== 'POST') return json(res, {}, 404)

  if (
    path === '/internal/scheduler/daily' ||
    path === '/internal/on/app/install' ||
    path === '/internal/on/app/upgrade'
  ) {
    await ensureDailyPost(today)
    return json(res, {status: 'ok'})
  }
  if (path === '/internal/on/menu/new-post') {
    const url = await ensureDailyPost(today)
    return json(res, {
      showToast: {
        text: url ? 'Opening Dock by Dusk.' : 'Today’s post is being created.',
      },
      navigateTo: url,
    })
  }
  if (
    path !== '/api/tutorial' &&
    path !== '/api/attempt' &&
    path !== '/api/comment'
  ) {
    return json(res, {}, 404)
  }
  if (!user) return json(res, {}, 401)
  if (path === '/api/tutorial') {
    await redis.set(tutorialKey(user), '1')
    return json(res, {})
  }
  const payload = await body(req).catch(() => undefined)
  const day = payload?.day
  if (!day || !playableDays(today).includes(day)) return json(res, {}, 400)
  if (path === '/api/comment') {
    const attempt = parseAttempt(await redis.get(key(user, day)))
    if (!attempt || !context.postId) return json(res, {}, 400)
    const commentKey = `lf:v2:comment:${context.postId}:${user}:${day}:${attempt.score}`
    const lock = await redis.set(commentKey, 'pending', {
      nx: true,
      expiration: new Date(Date.now() + 120_000),
    })
    if (!lock) {
      const posted = (await redis.get(commentKey)) === 'posted'
      return json(res, {}, posted ? 200 : 409)
    }
    await reddit.submitComment({
      id: context.postId,
      text: shareText(day, attempt.score),
      runAs: 'USER',
    })
    await redis.set(commentKey, 'posted')
    return json(res, {})
  }
  const moves = payload?.moves
  let score: number
  try {
    if (!moves) return json(res, {}, 400)
    score = replay(dailyBoard(day), moves).coins
  } catch {
    return json(res, {}, 400)
  }
  const name = await reddit.getCurrentUsername()
  if (!name) return json(res, {}, 401)
  const improved = await storeBest(user, name, day, now, {score, moves})
  const updated = await profile(now, user)
  if (improved && context.subredditName) {
    try {
      await reddit.setUserFlair({
        subredditName: context.subredditName,
        username: name,
        text: `Today ${updated.best[today] ?? 0} · Week ${updated.weekly}`,
      })
    } catch (error) {
      console.warn('Could not update Dock by Dusk flair:', error)
    }
  }
  return json(res, updated)
}

export async function onReq(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    await handle(req, res)
  } catch (error) {
    console.error('Dock by Dusk request failed:', error)
    if (!res.headersSent) json(res, {}, 503)
  }
}
