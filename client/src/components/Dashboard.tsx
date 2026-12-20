import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/client'
import type { DashboardData, Opinion, Song, Stage, User } from '../types'
import { EventAnalytics } from './EventAnalytics'
import { Notification } from './Notification'

const SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12]

function AutoGrowComment({
  value,
  onSave,
}: {
  value: string
  onSave: (value: string) => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const resize = (element: HTMLTextAreaElement) => {
    element.style.height = 'auto'
    element.style.height = `${element.scrollHeight}px`
  }
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    resize(element)
    let width = element.clientWidth
    const observer = new ResizeObserver(() => {
      if (element.clientWidth > 0 && element.clientWidth !== width) {
        width = element.clientWidth
        resize(element)
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      defaultValue={value}
      onInput={(event) => resize(event.currentTarget)}
      onBlur={(event) => onSave(event.currentTarget.value)}
      placeholder="Напишите мнение…"
    />
  )
}

function DashboardCell({
  song,
  user,
  stage,
  open,
  meId,
  opinion,
  onSaveScore,
  onSaveNote,
  mobileSelected,
}: {
  song: Song
  user: User
  stage: Stage
  open: boolean
  meId: number
  opinion?: Opinion
  onSaveScore: (songId: number, stage: Stage, score: number | string) => void
  onSaveNote: (songId: number, stage: Stage, note: string) => void
  mobileSelected: boolean
}) {
  const editable = user.id === meId && open
  const mobileClass = mobileSelected ? ' mobile-selected' : ''
  if (!editable)
    return (
      <>
        <td className={`score-cell${mobileClass}`}>
          <span className="mobile-cell-label">Оценка</span>
          {opinion?.score ?? '–'}
        </td>
        <td className={`note opinion-cell${mobileClass}`}>
          <span className="mobile-cell-label">Мнение</span>
          {opinion?.note || <span className="muted">Нет мнения</span>}
        </td>
      </>
    )
  return (
    <>
      <td className={`mine score-cell${mobileClass}`}>
        <span className="mobile-cell-label">Оценка</span>
        <select
          aria-label={`Оценка для ${song.name}`}
          value={opinion?.score ?? 0}
          onChange={(event) => onSaveScore(song.id, stage, event.target.value)}
        >
          {SCORES.map((score) => (
            <option key={score}>{score}</option>
          ))}
        </select>
      </td>
      <td className={`mine note opinion-cell${mobileClass}`}>
        <span className="mobile-cell-label">Мнение</span>
        <AutoGrowComment
          value={opinion?.note || ''}
          onSave={(note) => onSaveNote(song.id, stage, note)}
        />
      </td>
    </>
  )
}

export function Dashboard({
  me,
  onLogout,
  onAdmin,
}: {
  me: User
  onLogout: () => void
  onAdmin: () => void
}) {
  const [data, setData] = useState<DashboardData | null>(null),
    [eventId, setEventId] = useState<number | null>(null),
    [error, setError] = useState('')
  const [mobileStage, setMobileStage] = useState<Stage | null>(null)
  const [mobileUserId, setMobileUserId] = useState(me.id)
  const [view, setView] = useState<'scores' | 'analytics'>('scores')
  const dashboardRequest = useRef<AbortController | null>(null)
  const activeEventTab = useRef<HTMLDivElement>(null)
  const requestedEventId = useRef<number | null>(null)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const load = async (id: number | null = eventId) => {
    requestedEventId.current = id
    dashboardRequest.current?.abort()
    const controller = new AbortController()
    dashboardRequest.current = controller
    try {
      const result = await api.dashboard(id, controller.signal)
      if (result) {
        requestedEventId.current = result.selected_event_id
        setData(result)
        setEventId(result.selected_event_id)
        setError('')
      }
    } catch (e) {
      if (controller.signal.aborted) return
      setError((e as Error).message)
    } finally {
      if (dashboardRequest.current === controller) {
        dashboardRequest.current = null
      }
    }
  }
  useEffect(() => {
    void load()
    return () => dashboardRequest.current?.abort()
  }, [])
  useLayoutEffect(() => {
    const active = activeEventTab.current
    const nav = active?.parentElement
    if (!active || !nav) return
    const tabBounds = active.getBoundingClientRect()
    const navBounds = nav.getBoundingClientRect()
    if (tabBounds.right > navBounds.right) {
      nav.scrollLeft += tabBounds.right - navBounds.right
    } else if (tabBounds.left < navBounds.left) {
      nav.scrollLeft += tabBounds.left - navBounds.left
    }
  }, [eventId])
  const opinions = useMemo(
    () =>
      new Map<string, Opinion>(
        (data?.opinions ?? []).map((item) => [
          `${item.song_id}:${item.user_id}:${item.stage}`,
          item,
        ]),
      ),
    [data],
  )
  function enqueueSave(action: () => Promise<unknown>) {
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        await action()
        await load(requestedEventId.current)
      } catch (e) {
        setError((e as Error).message)
      }
    })
  }
  function saveScore(songId: number, stage: Stage, score: number | string) {
    enqueueSave(() =>
      api.saveOpinionScore({
        song_id: songId,
        event_id: eventId,
        stage,
        score: Number(score),
      }),
    )
  }
  function saveNote(songId: number, stage: Stage, note: string) {
    enqueueSave(() =>
      api.saveOpinionNote({ song_id: songId, event_id: eventId, stage, note }),
    )
  }
  if (!data)
    return (
      <main className="loading-screen">
        <span className="loader" />
        Загружаем оценки…
        {error && (
          <Notification
            type="error"
            message={error}
            onClose={() => setError('')}
          />
        )}
      </main>
    )
  const average = (song: Song, stage: Stage) => {
    const scores = data.users
      .map((user) => opinions.get(`${song.id}:${user.id}:${stage}`)?.score)
      .filter((score): score is number => score !== undefined)
    return scores.length
      ? (scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(
          1,
        )
      : '–'
  }
  const event = data.events.find((item) => item.id === eventId)
  const selectedStage =
    mobileStage ??
    (event?.final_stage_open && !event.first_stage_open ? 'FINAL' : 'FIRST')
  const selectedUserId =
    data.users.find((user) => user.id === mobileUserId)?.id ?? data.users[0]?.id
  return (
    <main className="app-shell dashboard-page">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark small" aria-hidden="true">
            ?
          </span>
          <div>
            <span className="eyebrow">Надо придумать название</span>
            <h1>Надо придумать название</h1>
          </div>
        </div>
        <div className="user-menu">
          <span className="user-chip">
            <span className="avatar">
              {me.username.slice(0, 1).toUpperCase()}
            </span>
            <span>
              <small>Вы вошли как</small>
              <b>{me.username}</b>
            </span>
          </span>
          {me.is_admin && (
            <button type="button" className="button-quiet" onClick={onAdmin}>
              Администрирование
            </button>
          )}
          <button type="button" className="button-ghost" onClick={onLogout}>
            Выйти
          </button>
        </div>
      </header>
      <section className="page-intro">
        <div>
          <span className="eyebrow">
            {view === 'scores' ? 'Общие оценки' : 'Дашборд'}
          </span>
          <h2>
            {event ? `${event.name} ${event.year}` : 'Выберите мероприятие'}
          </h2>
          <p>
            Кто найдет больше всех багов, тому дадим эксклюзивный смайлик в имя
          </p>
        </div>
        {event && (
          <div className="stage-status">
            <span className={event.first_stage_open ? 'status open' : 'status'}>
              Первый этап · {event.first_stage_open ? 'открыт' : 'закрыт'}
            </span>
            <span className={event.final_stage_open ? 'status open' : 'status'}>
              Финал · {event.final_stage_open ? 'открыт' : 'закрыт'}
            </span>
          </div>
        )}
      </section>
      {error && (
        <Notification
          type="error"
          message={error}
          onClose={() => setError('')}
        />
      )}
      <nav className="tabs event-tabs" aria-label="Мероприятия">
        {data.events.map((item) => {
          const selected = item.id === eventId
          return (
            <div
              className="event-tab-group"
              key={item.id}
              ref={selected ? activeEventTab : null}
            >
              <button
                type="button"
                aria-pressed={selected}
                className={`event-tab${selected ? ' active' : ''}`}
                onClick={() => void load(item.id)}
              >
                <span>{item.name}</span>
                <small>{item.year}</small>
              </button>
              {selected && (
                <div
                  className="event-view-tabs"
                  role="group"
                  aria-label="Представление выбранного мероприятия"
                >
                  <button
                    type="button"
                    className={view === 'scores' ? 'active' : ''}
                    aria-pressed={view === 'scores'}
                    onClick={() => setView('scores')}
                  >
                    Оценки
                  </button>
                  <button
                    type="button"
                    className={view === 'analytics' ? 'active' : ''}
                    aria-pressed={view === 'analytics'}
                    onClick={() => setView('analytics')}
                  >
                    Дашборд
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </nav>
      {data.events.length === 0 ? (
        <section className="empty-state">
          <span>♫</span>
          <h3>Мероприятий пока нет</h3>
          <p>
            Как только администратор добавит мероприятие, оно появится здесь.
          </p>
        </section>
      ) : view === 'analytics' ? (
        <EventAnalytics data={data} opinions={opinions} meId={me.id} />
      ) : (
        <section className="data-panel">
          <div className="mobile-dashboard-controls">
            <label>
              Этап
              <select
                value={selectedStage}
                onChange={(event) =>
                  setMobileStage(event.target.value as Stage)
                }
              >
                <option value="FIRST">Первое прослушивание</option>
                <option value="FINAL">Финальное прослушивание</option>
              </select>
            </label>
            <label>
              Чьи оценки
              <select
                value={selectedUserId ?? ''}
                onChange={(event) =>
                  setMobileUserId(Number(event.target.value))
                }
              >
                {data.users.map((user) => (
                  <option value={user.id} key={user.id}>
                    {user.username}
                    {user.id === me.id ? ' (вы)' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div
            className="table dashboard-table"
            tabIndex={0}
            role="region"
            aria-label="Таблица оценок"
          >
            <table>
              <thead>
                <tr className="stage-row">
                  <th rowSpan={3} className="sticky">
                    Участник
                  </th>
                  <th colSpan={data.users.length * 2 + 1}>
                    Первое прослушивание
                  </th>
                  <th colSpan={data.users.length * 2 + 1}>
                    Финальное прослушивание
                  </th>
                </tr>
                <tr className="people-row">
                  {data.users.map((user) => (
                    <th
                      colSpan={2}
                      className={user.id === me.id ? 'mine' : ''}
                      key={`first-${user.id}`}
                    >
                      {user.username}
                      {user.id === me.id && <small>Вы</small>}
                    </th>
                  ))}
                  <th rowSpan={2}>Средняя</th>
                  {data.users.map((user) => (
                    <th
                      colSpan={2}
                      className={user.id === me.id ? 'mine' : ''}
                      key={`final-${user.id}`}
                    >
                      {user.username}
                      {user.id === me.id && <small>Вы</small>}
                    </th>
                  ))}
                  <th rowSpan={2}>Средняя</th>
                </tr>
                <tr className="labels-row">
                  {[...data.users, ...data.users].flatMap((user, index) => [
                    <th key={`score-${user.id}-${index}`}>Оценка</th>,
                    <th key={`note-${user.id}-${index}`}>Мнение</th>,
                  ])}
                </tr>
              </thead>
              <tbody>
                {data.songs.map((song) => (
                  <tr key={song.id}>
                    <td className="sticky song-cell">
                      <span className="country">{song.country}</span>
                      {song.url ? (
                        <a href={song.url} target="_blank" rel="noreferrer">
                          {song.name}
                          <span aria-hidden="true"> ↗</span>
                        </a>
                      ) : (
                        <strong>{song.name}</strong>
                      )}
                      <small>{song.artist}</small>
                    </td>
                    {data.users.map((user) => (
                      <DashboardCell
                        key={`first-${user.id}`}
                        song={song}
                        user={user}
                        stage="FIRST"
                        open={Boolean(event?.first_stage_open)}
                        meId={me.id}
                        opinion={opinions.get(`${song.id}:${user.id}:FIRST`)}
                        onSaveScore={saveScore}
                        onSaveNote={saveNote}
                        mobileSelected={
                          selectedStage === 'FIRST' &&
                          selectedUserId === user.id
                        }
                      />
                    ))}
                    <td
                      className={`average${selectedStage === 'FIRST' ? ' mobile-selected' : ''}`}
                    >
                      <span className="mobile-cell-label">Средняя</span>
                      {average(song, 'FIRST')}
                    </td>
                    {data.users.map((user) => (
                      <DashboardCell
                        key={`final-${user.id}`}
                        song={song}
                        user={user}
                        stage="FINAL"
                        open={Boolean(event?.final_stage_open)}
                        meId={me.id}
                        opinion={opinions.get(`${song.id}:${user.id}:FINAL`)}
                        onSaveScore={saveScore}
                        onSaveNote={saveNote}
                        mobileSelected={
                          selectedStage === 'FINAL' &&
                          selectedUserId === user.id
                        }
                      />
                    ))}
                    <td
                      className={`average${selectedStage === 'FINAL' ? ' mobile-selected' : ''}`}
                    >
                      <span className="mobile-cell-label">Средняя</span>
                      {average(song, 'FINAL')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  )
}
