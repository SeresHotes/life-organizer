import { ON_MAIN_SCREEN, dayKey, moveKey, sortByOrder, taskOrder, useStore, type Project, type Routine, type Task } from '../store'
import { useRoutineDone } from '../hooks'
import { ListScreen } from '../components/ListScreen'
import { SortableList } from '../components/SortableList'
import { AddForm } from '../components/AddItem'
import { ProjectBadge, RoutineRow, TaskList, TaskRow } from '../components/Lists'

/**
 * All tasks in one list, routines among them: own ones, one slot per active project (its first open task)
 * and routines of active projects. Ordered by mainOrder.tasks.
 */
export function TasksScreen({ adding = false }: { adding?: boolean }) {
  const s = useStore()
  const { now, isDone } = useRoutineDone()
  const planned = new Set((s.days[dayKey(s.dayStartHour, new Date(now))] ?? []).map((x) => x.id))
  type Entry = { id: string; owner: string | null; project?: Project } & (
    | { kind: 'task'; task: Task }
    | { kind: 'routine'; routine: Routine }
  )
  const active = s.projects.filter((p) => ON_MAIN_SCREEN.includes(p.status))
  const entries: Entry[] = [
    ...active.flatMap((p): Entry[] => {
      const t = p.tasks.find((x) => !x.done)
      return t ? [{ id: 'project:' + p.id, kind: 'task', owner: p.id, task: t, project: p }] : []
    }),
    ...s.tasks.filter((t) => !t.done).map((t): Entry => ({ id: t.id, kind: 'task', owner: null, task: t })),
    ...active.flatMap((p) =>
      p.routines.map((r): Entry => ({ id: r.id, kind: 'routine', owner: p.id, routine: r, project: p })),
    ),
    ...s.routines.map((r): Entry => ({ id: r.id, kind: 'routine', owner: null, routine: r })),
  ]
  const waiting = (e: Entry) => e.kind === 'routine' && isDone(e.routine)
  const open = sortByOrder(
    entries.filter((e) => !waiting(e)),
    taskOrder(s.mainOrder),
  )
  // routines that are done wait at the bottom until they open again
  const resting = entries
    .filter(waiting)
    .sort((a, b) => (a.kind === 'routine' && b.kind === 'routine' ? a.routine.doneAt - b.routine.doneAt : 0))
  const done = s.tasks.filter((t) => t.done)
  const row = (e: Entry) => {
    const badge = e.project && <ProjectBadge project={e.project} />
    const item = e.kind === 'task' ? e.task : e.routine
    const inToday = planned.has(item.id)
    const action = (
      <button
        className={'today-btn' + (inToday ? ' on' : '')}
        title={inToday ? 'Убрать из сегодня' : 'Добавить в сегодня'}
        onClick={() =>
          inToday
            ? s.planRemove(item.id)
            : s.planAdd(
                { id: item.id, type: e.kind, owner: e.owner, text: item.text },
                e.kind === 'routine' && isDone(e.routine),
              )
        }
      >
        {inToday ? '☀ ✓' : '+ ☀'}
      </button>
    )
    return e.kind === 'task' ? (
      <TaskRow owner={e.owner} task={e.task} badge={badge} action={action} />
    ) : (
      <RoutineRow owner={e.owner} routine={e.routine} badge={badge} action={action} />
    )
  }
  return (
    <ListScreen
      title="Задачи"
      count={open.length}
      addLabel="+ Задача"
      startAdding={adding}
      add={(close) => (
        <AddForm
          label="Новая задача"
          withSphere
          withInterval="optional"
          onAdd={(t, sp, interval) => (interval ? s.addRoutine(null, t, sp, interval) : s.addTask(null, t, sp))}
          onClose={() => {
            close()
            // opened from the today screen as #/tasks/new: drop "new", so reopening the tab doesn't open the form
            if (adding) history.replaceState(null, '', '#/tasks')
          }}
        />
      )}
    >
      <SortableList
        items={open}
        onReorder={(a, o) => s.setMainOrder('tasks', moveKey(open.map((e) => e.id), a, o))}
        render={row}
      />
      <SortableList items={resting} render={row} />
      {done.length > 0 && <div className="divider">Выполнено · {done.length}</div>}
      <TaskList show="done" />
      {done.length > 0 && (
        <button className="link-btn" onClick={() => confirm('Удалить все выполненные задачи?') && s.clearDoneTasks()}>
          Очистить выполненные
        </button>
      )}
    </ListScreen>
  )
}
