import type { Opinion, Song, Stage, User } from './types'

export interface CountryScores {
  country: string
  first: number | null
  final: number | null
}

export type OpinionIndex = ReadonlyMap<string, Opinion>

export function countryScores(
  songs: Song[],
  users: User[],
  opinions: OpinionIndex,
  userId?: number,
): CountryScores[] {
  const countries = new Map<string, { first: number[]; final: number[] }>()
  const voters =
    userId === undefined ? users : users.filter((user) => user.id === userId)
  for (const song of songs) {
    const scores = countries.get(song.country) ?? { first: [], final: [] }
    countries.set(song.country, scores)
    for (const user of voters) {
      for (const stage of ['FIRST', 'FINAL'] as Stage[]) {
        const score = opinions.get(`${song.id}:${user.id}:${stage}`)?.score
        if (typeof score === 'number' && Number.isFinite(score)) {
          scores[stage === 'FIRST' ? 'first' : 'final'].push(score)
        }
      }
    }
  }
  const average = (scores: number[]) =>
    scores.length
      ? scores.reduce((sum, score) => sum + score, 0) / scores.length
      : null
  return Array.from(countries, ([country, scores]) => ({
    country,
    first: average(scores.first),
    final: average(scores.final),
  })).sort((a, b) => a.country.localeCompare(b.country, 'ru'))
}

export interface RankedCountry extends CountryScores {
  value: number
}

export function countryRankings(rows: CountryScores[]) {
  const byValue =
    (descending: boolean) => (a: RankedCountry, b: RankedCountry) =>
      (descending ? b.value - a.value : a.value - b.value) ||
      a.country.localeCompare(b.country, 'ru')
  const top = (stage: 'first' | 'final') =>
    rows
      .flatMap((row) =>
        row[stage] === null ? [] : [{ ...row, value: row[stage] }],
      )
      .sort(byValue(true))
      .slice(0, 5)
  const changes = rows.flatMap((row) =>
    row.first === null || row.final === null
      ? []
      : [{ ...row, value: row.final - row.first }],
  )
  return {
    first: top('first'),
    final: top('final'),
    growth: changes
      .filter((row) => row.value > 0)
      .sort(byValue(true))
      .slice(0, 1),
    decline: changes
      .filter((row) => row.value < 0)
      .sort(byValue(false))
      .slice(0, 1),
  }
}
