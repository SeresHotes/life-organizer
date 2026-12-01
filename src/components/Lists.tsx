import type { ReactNode } from 'react'
import { dayKey, routineMeta, routineReopenAt, useStore, type Note, type NoteKind, type Owner, type Project, type Routine, type Task } from '../store'
import { navigate, useRoutineDone } from '../hooks'
import { SortableList } from './SortableList'
import { IntervalChips, ItemRow } from './ItemRow'

type Show = 'open' | 'done' | 'all'

type ListProps<T> = {
  /** Main screen (null) or a project id. */
  owner?: Owner
  /** Optional extra filter, e.g. by sphere. */
  filter?: (x: T) => boolean
  show?: Show
}

const pass = () => true

/** Small project label shown on project items; tapping it opens the project. */
export function ProjectBadge({ project }: { project: Project }) {
  const color = useStore((s) => s.spheres.find((x) => x.id === project.sphereId)?.color)
  return (
    <span
      className="badge"
      style={{ borderColor: color }}
      onClick={(e) => {
        e.stopPropagation()
        navigate('project/' + project.id)
      }}
    >
      {project.title}
    </span>
  )
}

/** "+ ☀" adds an item to today's plan, "☀ ✓" (it's there already) takes it out. */
export function TodayButton({ id, type, owner, text, done = false }: { id: string; type: 'task' | 'routine'; owner: Owner; text: string; done?: boolean }) {
  const s = useStore()
  const { now } = useRoutineDone()
  const inToday = (s.days[dayKey(s.dayStartHour, new Date(now))] ?? []).some((x) => x.id === id)
  return (
    <button
      className={'today-btn' + (inToday ? ' on' : '')}
      title={inToday ? 'Убрать из сегодня' : 'Добавить в сегодня'}
      onClick={() => (inToday ? s.planRemove(id) : s.planAdd({ id, type, owner, text }, done))}
    >
      {inToday ? '☀ ✓' : '+ ☀'}
    </button>
  )
}

/**
 * A task, the same row on every screen (today and past days, tasks, project, sphere): checkbox, "for today" button,
 * and in the editor "next step". `badge` marks project tasks shown outside their project.
 */
export function TaskRow({
  owner,
  task: t,
  badge,
  done: doneOverride,
  onToggle,
  closed,
}: {
  owner: Owner
  task: Task
  badge?: ReactNode
  /** A day's plan (today or past) passes its own mark and toggle. */
  done?: boolean
  onToggle?: () => void
  /** A day's task not done that day but closed later: "закрыта 1 дек." (may be a link to that day). */
  closed?: ReactNode
}) {
  const s = useStore()
  const done = doneOverride ?? t.done
  const inToday = useStore((st) => (st.days[dayKey(st.dayStartHour)] ?? []).some((x) => x.id === t.id))
  const prev = useStore((st) =>
    t.after ? (owner === null ? st.tasks : st.projects.find((p) => p.id === owner)?.tasks)?.find((x) => x.id === t.after) : undefined,
  )
  return (
    <ItemRow
      text={t.text}
      done={done}
      badge={badge}
      crumb={prev && '↳ после: ' + prev.text}
      doneElsewhere={closed !== undefined}
      meta={closed}
      action={!done && !t.done && <TodayButton id={t.id} type="task" owner={owner} text={t.text} />}
      sphereId={owner === null ? t.sphereId : null}
      onSphere={owner === null ? (sphereId) => s.updateTask(owner, t.id, { sphereId }) : undefined}
      onToggle={onToggle ?? (() => s.toggleTask(owner, t.id))}
      onSave={(text) => s.updateTask(owner, t.id, { text })}
      onDelete={() => s.deleteTask(owner, t.id)}
      onNext={(text, toToday) => s.addNextTask(owner, t.id, text, toToday)}
      nextToday={inToday}
    />
  )
}

/**
 * A routine; when done shows how long until it opens again.
 * In today's plan `done` / `onToggle` come from the day's mark (an hourly routine may have reopened since).
 */
export function RoutineRow({
  owner,
  routine: r,
  badge,
  done: doneOverride,
  onToggle,
}: {
  owner: Owner
  routine: Routine
  badge?: ReactNode
  done?: boolean
  onToggle?: () => void
}) {
  const s = useStore()
  const { now, dayStartHour } = useRoutineDone()
  const reopenAt = routineReopenAt(r, dayStartHour)
  const resting = reopenAt !== null && now < reopenAt
  const done = doneOverride ?? resting
  return (
    <ItemRow
      text={r.text}
      done={done}
      badge={badge}
      meta={routineMeta(r, now, dayStartHour)}
      action={!done && <TodayButton id={r.id} type="routine" owner={owner} text={r.text} done={resting} />}
      editExtra={<IntervalChips value={r.interval} onChange={(interval) => s.updateRoutine(owner, r.id, { interval })} />}
      sphereId={owner === null ? r.sphereId : null}
      onSphere={owner === null ? (sphereId) => s.updateRoutine(owner, r.id, { sphereId }) : undefined}
      onToggle={onToggle ?? (() => s.toggleRoutine(owner, r.id))}
      onSave={(text) => s.updateRoutine(owner, r.id, { text })}
      onDelete={() => s.deleteRoutine(owner, r.id)}
    />
  )
}

/** Open tasks first, then closed ones; each part is sortable on its own. */
export function TaskList({
  owner = null,
  filter = pass,
  show = 'all',
  afterOpen,
}: ListProps<Task> & { afterOpen?: ReactNode }) {
  const s = useStore()
  const all = owner === null ? s.tasks : (s.projects.find((p) => p.id === owner)?.tasks ?? [])
  const tasks = all.filter(filter)
  const open = tasks.filter((t) => !t.done)
  const done = tasks.filter((t) => t.done)
  const part = (items: Task[], isDone: boolean) => (
    <SortableList
      items={items}
      onReorder={(a, o) => s.reorderTasks(owner, a, o, isDone)}
      render={(t) => <TaskRow owner={owner} task={t} />}
    />
  )
  return (
    <>
      {show !== 'done' && part(open, false)}
      {afterOpen}
      {show === 'all' && done.length > 0 && <div className="divider">Выполнено · {done.length}</div>}
      {show !== 'open' && part(done, true)}
    </>
  )
}

/** Routines: open ones (sortable) first, then the done ones in completion order. */
export function RoutineList({ owner = null, filter = pass }: ListProps<Routine>) {
  const s = useStore()
  const { isDone } = useRoutineDone()
  const all = owner === null ? s.routines : (s.projects.find((p) => p.id === owner)?.routines ?? [])
  const routines = all.filter(filter)
  const open = routines.filter((r) => !isDone(r))
  const done = routines.filter(isDone).sort((a, b) => a.doneAt - b.doneAt)
  const row = (r: Routine) => <RoutineRow owner={owner} routine={r} />
  return (
    <>
      <SortableList items={open} onReorder={(a, o) => s.reorderRoutines(owner, a, o)} render={row} />
      <SortableList items={done} render={row} />
    </>
  )
}

/** Notes or thoughts: active ones, or archived ones (show='done'). */
export function NoteList({
  filter = pass,
  show = 'open',
  kind = 'note',
}: Omit<ListProps<Note>, 'owner'> & { kind?: NoteKind }) {
  const s = useStore()
  const archived = show === 'done'
  const notes = s.notes.filter((n) => n.kind === kind && n.archived === archived && filter(n))
  return (
    <SortableList
      items={notes}
      onReorder={(a, o) => s.reorderNotes(a, o, archived)}
      render={(n) => (
        <ItemRow
          text={n.text}
          done={n.archived}
          toggleKind="archive"
          sphereId={n.sphereId}
          onSphere={(sphereId) => s.updateNote(n.id, { sphereId })}
          onToggle={() => s.toggleNoteArchived(n.id)}
          onSave={(text) => s.updateNote(n.id, { text })}
          onDelete={() => s.deleteNote(n.id)}
        />
      )}
    />
  )
}
