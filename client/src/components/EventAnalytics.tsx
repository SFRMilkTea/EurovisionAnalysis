import { useMemo } from 'react'
import {
  countryRankings,
  countryScores,
  type CountryScores,
  type OpinionIndex,
  type RankedCountry,
} from '../analytics'
import type { DashboardData } from '../types'

const numberFormat = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 2,
})
const formatScore = (value: number | null) =>
  value === null ? '—' : numberFormat.format(value)
const formatChange = (value: number) =>
  value > 0 ? `+${formatScore(value)}` : `−${formatScore(Math.abs(value))}`

function ScoreBar({
  score,
  stage,
  country,
}: {
  score: number | null
  stage: 'first' | 'final'
  country: string
}) {
  const title = `${country} · ${stage === 'first' ? 'Первое прослушивание' : 'Финальное прослушивание'}: ${score === null ? 'нет оценки' : formatScore(score)}`
  return (
    <div
      className={`analytics-bar-track ${stage}`}
      role="img"
      aria-label={title}
      title={title}
    >
      <div
        className="analytics-bar"
        style={{ height: `${((score ?? 0) / 12) * 100}%` }}
      >
        <span
          className={
            score === null
              ? 'analytics-bar-value missing'
              : 'analytics-bar-value'
          }
          aria-hidden="true"
        >
          {formatScore(score)}
        </span>
      </div>
    </div>
  )
}

function ScoreChart({
  rows,
  title,
  label,
}: {
  rows: CountryScores[]
  title: string
  label: string
}) {
  const hasScores = rows.some((row) => row.first !== null || row.final !== null)
  return (
    <section className="content-card analytics-chart-card" aria-label={title}>
      <div className="analytics-chart-header">
        <div>
          <h3>{title}</h3>
          <p>{label} · шкала от 0 до 12</p>
        </div>
        <div className="analytics-legend">
          <span>
            <i className="first" />
            Первое прослушивание
          </span>
          <span>
            <i className="final" />
            Финальное прослушивание
          </span>
        </div>
      </div>
      {!rows.length || !hasScores ? (
        <p className="analytics-no-data">
          Пока нет оценок для построения графика.
        </p>
      ) : (
        <div className="analytics-chart">
          <div className="analytics-axis" aria-hidden="true">
            {[12, 9, 6, 3, 0].map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>
          <div
            className="analytics-chart-scroll"
            tabIndex={0}
            role="region"
            aria-label={title + ', страны и оценки'}
          >
            <div
              className="analytics-chart-grid"
              style={{
                gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))`,
                minWidth: `${rows.length * 5}rem`,
              }}
            >
              {rows.map((row) => (
                <div className="analytics-chart-group" key={row.country}>
                  <div className="analytics-plot">
                    <ScoreBar
                      country={row.country}
                      score={row.first}
                      stage="first"
                    />
                    <ScoreBar
                      country={row.country}
                      score={row.final}
                      stage="final"
                    />
                  </div>
                  <span className="analytics-country">{row.country}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function RankingCard({
  title,
  rows,
  type,
  empty,
}: {
  title: string
  rows: RankedCountry[]
  type: 'first' | 'final'
  empty: string
}) {
  return (
    <section className={`content-card analytics-ranking ${type}`}>
      <h3>{title}</h3>
      {rows.length ? (
        <ol className="analytics-ranking-list">
          {rows.map((row, index) => (
            <li key={row.country}>
              <span className="analytics-rank">{index + 1}</span>
              <div className="analytics-ranked-country">
                <strong>{row.country}</strong>
              </div>
              <span className="analytics-ranked-score">
                {formatScore(row.value)}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="analytics-no-data">{empty}</p>
      )}
    </section>
  )
}

function ChangeSummary({
  title,
  row,
  type,
  empty,
}: {
  title: string
  row?: RankedCountry
  type: 'growth' | 'decline'
  empty: string
}) {
  return (
    <div className={`analytics-change ${type}`}>
      <h3>{title}</h3>
      {row ? (
        <div className="analytics-change-row">
          <div className="analytics-ranked-country">
            <strong>{row.country}</strong>
            <small>
              {formatScore(row.first)} → {formatScore(row.final)}
            </small>
          </div>
          <span className="analytics-ranked-score">
            {formatChange(row.value)}
          </span>
        </div>
      ) : (
        <p className="analytics-no-data">{empty}</p>
      )}
    </div>
  )
}

function AnalyticsGroup({
  rows,
  title,
  label,
}: {
  rows: CountryScores[]
  title: string
  label: string
}) {
  const rankings = countryRankings(rows)
  const comparable = rows.some(
    (row) => row.first !== null && row.final !== null,
  )
  return (
    <div className="analytics-group">
      <ScoreChart rows={rows} title={title} label={label} />
      <div className="analytics-rankings">
        <section
          className="content-card analytics-ranking analytics-changes"
          aria-label="Наибольший прирост и спад"
        >
          <ChangeSummary
            title="Наибольший прирост"
            row={rankings.growth[0]}
            type="growth"
            empty={
              comparable
                ? 'Нет положительных изменений.'
                : 'Нет оценок на обоих этапах.'
            }
          />
          <ChangeSummary
            title="Наибольший спад"
            row={rankings.decline[0]}
            type="decline"
            empty={
              comparable
                ? 'Нет отрицательных изменений.'
                : 'Нет оценок на обоих этапах.'
            }
          />
        </section>
        <RankingCard
          title="Первый топ-5"
          rows={rankings.first}
          type="first"
          empty="Нет оценок первого этапа."
        />
        <RankingCard
          title="Финальный топ-5"
          rows={rankings.final}
          type="final"
          empty="Нет оценок финального этапа."
        />
      </div>
    </div>
  )
}

export function EventAnalytics({
  data,
  opinions,
  meId,
}: {
  data: DashboardData
  opinions: OpinionIndex
  meId: number
}) {
  const overall = useMemo(
    () => countryScores(data.songs, data.users, opinions),
    [data, opinions],
  )
  const personal = useMemo(
    () =>
      data.users.map((user) => ({
        user,
        rows: countryScores(data.songs, data.users, opinions, user.id),
      })),
    [data, opinions],
  )
  if (!data.songs.length)
    return (
      <section className="empty-state">
        <span>♫</span>
        <h3>В мероприятии пока нет песен</h3>
        <p>Статистика появится после добавления участников и оценок.</p>
      </section>
    )
  return (
    <section className="event-analytics" aria-label="Дашборд мероприятия">
      <div className="analytics-section-heading">
        <h2>Общая статистика</h2>
        <p>
          Средние по выставленным оценкам. Пропущенные оценки не учитываются.
        </p>
      </div>
      <AnalyticsGroup
        rows={overall}
        title="Средние оценки по странам"
        label="Средняя оценка всех пользователей"
      />
      <div className="analytics-section-heading personal-heading">
        <h2>Статистика пользователей</h2>
      </div>
      {personal.length ? (
        personal.map(({ user, rows }) => (
          <section
            className="analytics-person"
            key={user.id}
            aria-label={`Статистика: ${user.username}`}
          >
            <div className="analytics-person-heading">
              <span className="avatar" aria-hidden="true">
                {user.username.slice(0, 1).toUpperCase()}
              </span>
              <h3>{user.username}</h3>
              {user.id === meId && <span className="analytics-you">Вы</span>}
            </div>
            <AnalyticsGroup
              rows={rows}
              title="Оценки по странам"
              label="Оценки пользователя"
            />
          </section>
        ))
      ) : (
        <p className="analytics-no-data">Нет пользователей.</p>
      )}
    </section>
  )
}
