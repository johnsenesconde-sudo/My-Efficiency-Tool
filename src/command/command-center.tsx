import { useEffect, useMemo, useState } from "react"
import { projectProgress, statusLabel } from "@/command/progress"
import { loadCommandState, saveCommandState, touchProject } from "@/command/store"
import type { AutomationProject, CommandState, ProjectStatus, TestRun } from "@/command/types"
import { AcquisitionsLab } from "@/command/acquisitions-lab"
import { DeadLeadLab } from "@/command/dead-lead-lab"
import { WORKFLOWS } from "@/command/workflows"

const fieldClass =
  "h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

type Section = "overview" | "projects" | "testing" | "history" | "integrations" | "docs"

export function CommandCenter({ email, accessToken, section }: { email: string; accessToken: string; section: Section }) {
  const [state, setState] = useState<CommandState>(() => loadCommandState(email))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filter, setFilter] = useState<ProjectStatus | "all" | "blocked">("all")
  const [metricOpen, setMetricOpen] = useState(false)
  const [layout, setLayout] = useState<"cards" | "table" | "kanban">("cards")
  const [query, setQuery] = useState("")
  useEffect(() => {
    setSelectedId(null)
  }, [section])

  function commit(next: CommandState) {
    setState(next)
    saveCommandState(email, next)
  }

  const visible = state.projects.filter((project) => {
    if (project.status === "archived" && filter !== "archived") return false
    if (filter === "blocked") return project.blockers.trim().length > 0 && project.status !== "archived"
    if (filter !== "all" && filter !== "archived" && project.status !== filter) return false
    if (filter === "archived" && project.status !== "archived") return false
    return project.name.toLowerCase().includes(query.toLowerCase())
  })

  const selected = state.projects.find((project) => project.id === selectedId) ?? null

  if (selected) {
    return (
      <ProjectDetail
        project={selected}
        runs={state.runs.filter((run) => run.projectId === selected.id)}
        accessToken={accessToken}
        onRun={(run) => {
          commit({
            ...state,
            runs: [run, ...state.runs],
            activity: [{ id: crypto.randomUUID(), at: new Date().toISOString(), text: `Recorded a ${run.status} dashboard run for ${selected.name}.` }, ...state.activity].slice(0, 30),
          })
        }}
        onBack={() => setSelectedId(null)}
        onSave={(project) => {
          commit({
            ...state,
            projects: state.projects.map((item) => (item.id === project.id ? touchProject(project) : item)),
            activity: [{ id: crypto.randomUUID(), at: new Date().toISOString(), text: `Updated ${project.name}.` }, ...state.activity].slice(0, 30),
          })
        }}
      />
    )
  }

  if (section === "overview") {
    return (
      <Overview
        state={state}
        filter={filter}
        metricOpen={metricOpen}
        onOpen={setSelectedId}
        onFilter={(next) => {
          setFilter(next)
          setMetricOpen(true)
        }}
      />
    )
  }
  if (section === "projects") {
    return (
      <Projects
        projects={visible}
        layout={layout}
        query={query}
        onQuery={setQuery}
        onLayout={setLayout}
        onOpen={setSelectedId}
        onCreate={() => {
          const created: AutomationProject = {
            id: crypto.randomUUID(),
            name: "New automation project",
            description: "",
            objective: "",
            status: "under_development",
            priority: "Medium",
            workflowVersion: "Not imported",
            startedAt: new Date().toISOString().slice(0, 10),
            targetAt: "",
            modifiedAt: new Date().toISOString(),
            dependencies: "",
            blockers: "",
            notes: "",
            nextAction: "Add the project details.",
            milestones: loadCommandState(email).projects[0]?.milestones.map((milestone) => ({ ...milestone, complete: false, completedAt: null, notes: "", tasks: [] })) ?? [],
            documents: [],
            historicalResults: [],
            workflowKey: null,
          }
          commit({
            ...state,
            projects: [created, ...state.projects],
            activity: [{ id: crypto.randomUUID(), at: new Date().toISOString(), text: `Created ${created.name}.` }, ...state.activity],
          })
          setSelectedId(created.id)
        }}
      />
    )
  }
  if (section === "testing") {
    return (
      <TestingLab
        projects={state.projects}
        accessToken={accessToken}
        onOpen={setSelectedId}
        onRun={(run) => {
          commit({
            ...state,
            runs: [run, ...state.runs],
            activity: [{ id: crypto.randomUUID(), at: new Date().toISOString(), text: `Recorded a ${run.status} Dead Lead dashboard run.` }, ...state.activity].slice(0, 30),
          })
        }}
      />
    )
  }
  if (section === "history") return <History state={state} />
  if (section === "integrations") return <Integrations />
  return <Docs projects={state.projects} onOpen={setSelectedId} />
}

function Overview({
  state,
  filter,
  metricOpen,
  onOpen,
  onFilter,
}: {
  state: CommandState
  filter: ProjectStatus | "all" | "blocked"
  metricOpen: boolean
  onOpen: (id: string) => void
  onFilter: (filter: ProjectStatus | "all" | "blocked") => void
}) {
  const active = state.projects.filter((project) => project.status !== "archived")
  const metrics = [
    ["Total automation projects", active.length, "all"],
    ["Under development", active.filter((project) => project.status === "under_development").length, "under_development"],
    ["Passed demo testing", active.filter((project) => project.status === "demo_passed").length, "demo_passed"],
    ["Awaiting external integrations", active.filter((project) => project.status === "awaiting_integration").length, "awaiting_integration"],
    ["Production ready", active.filter((project) => project.status === "production_ready").length, "production_ready"],
    ["Successful dashboard tests", state.runs.filter((run) => run.source === "dashboard" && run.status === "passed").length, "all"],
    ["Failed dashboard tests", state.runs.filter((run) => run.source === "dashboard" && run.status === "failed").length, "all"],
    ["Outstanding blockers", active.filter((project) => project.blockers.trim()).length, "blocked"],
  ] as const

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-soft)]">
        Counts come from the project registry saved in this browser. No dashboard test has been recorded yet.
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(([label, value, filter]) => (
          <button
            key={label}
            type="button"
            className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] px-4 py-4 text-left"
            onClick={() => onFilter(filter)}
          >
            <p className="text-sm text-[var(--ink-soft)]">{label}</p>
            <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
          </button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-medium">Upcoming tasks and milestones</h2>
          <ul className="mt-3 grid gap-2 text-sm">
            {active.flatMap((project) =>
              project.milestones.filter((milestone) => !milestone.complete).slice(0, 1).map((milestone) => (
                <li key={project.id}>
                  <button type="button" className="text-left text-[var(--reva-blue)]" onClick={() => onOpen(project.id)}>
                    {project.name}: {milestone.name}
                  </button>
                </li>
              )),
            )}
          </ul>
        </article>
        <article className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-medium">Recent development activity</h2>
          <ul className="mt-3 grid gap-2 text-sm text-[var(--ink-soft)]">
            {state.activity.map((item) => (
              <li key={item.id}>{item.text}</li>
            ))}
          </ul>
        </article>
      </div>
      {metricOpen ? (
        <article className="mt-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-medium">Matching projects</h2>
          <ul className="mt-3 grid gap-2 text-sm">
            {active
              .filter((project) => {
                if (filter === "blocked") return project.blockers.trim().length > 0
                if (filter === "all") return true
                return project.status === filter
              })
              .map((project) => (
                <li key={project.id}>
                  <button type="button" className="text-[var(--reva-blue)]" onClick={() => onOpen(project.id)}>
                    {project.name}
                  </button>
                </li>
              ))}
          </ul>
        </article>
      ) : null}
      <article className="mt-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-sm font-medium">Last successful test per automation</h2>
        <ul className="mt-3 grid gap-2 text-sm">
          {active.map((project) => {
            const last = state.runs.find((run) => run.projectId === project.id && run.source === "dashboard" && run.status === "passed")
            return (
              <li key={project.id}>
                {project.name}: {last ? last.finishedAt : "No successful dashboard test"}
              </li>
            )
          })}
        </ul>
      </article>
    </section>
  )
}

function Projects({
  projects,
  layout,
  query,
  onQuery,
  onLayout,
  onOpen,
  onCreate,
}: {
  projects: AutomationProject[]
  layout: "cards" | "table" | "kanban"
  query: string
  onQuery: (value: string) => void
  onLayout: (value: "cards" | "table" | "kanban") => void
  onOpen: (id: string) => void
  onCreate: () => void
}) {
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Automation Projects</h1>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">Progress is the share of completed milestones.</p>
        </div>
        <button type="button" className="h-10 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={onCreate}>
          New project
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <input className={fieldClass + " max-w-sm"} value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search projects" />
        {(["cards", "table", "kanban"] as const).map((item) => (
          <button key={item} type="button" className={`h-10 rounded-full px-4 text-sm ${layout === item ? "bg-[var(--reva-blue)] text-white" : "border border-[var(--line)]"}`} onClick={() => onLayout(item)}>
            {item}
          </button>
        ))}
      </div>
      {layout === "table" ? (
        <div className="mt-4 overflow-x-auto rounded-3xl border border-[var(--line)]">
          <table className="min-w-full text-left text-sm">
            <thead className="text-[var(--ink-soft)]">
              <tr>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">Blocker</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.id} className="border-t border-[var(--line)]">
                  <td className="px-4 py-3"><button type="button" className="text-[var(--reva-blue)]" onClick={() => onOpen(project.id)}>{project.name}</button></td>
                  <td className="px-4 py-3">{statusLabel(project.status)}</td>
                  <td className="px-4 py-3">{projectProgress(project)}%</td>
                  <td className="px-4 py-3">{project.blockers || "None recorded"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={`mt-4 grid gap-3 ${layout === "kanban" ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-2"}`}>
          {(layout === "kanban" ? (["under_development", "demo_passed", "awaiting_integration", "production_ready"] as const) : [null]).map((column) => (
            <div key={column ?? "all"} className="grid gap-3">
              {column ? <h2 className="text-sm font-medium">{statusLabel(column)}</h2> : null}
              {projects.filter((project) => !column || project.status === column).map((project) => (
                <button key={project.id} type="button" className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 text-left" onClick={() => onOpen(project.id)}>
                  <p className="font-medium">{project.name}</p>
                  <p className="mt-2 text-sm text-[var(--ink-soft)]">{statusLabel(project.status)} · {projectProgress(project)}%</p>
                  <p className="mt-2 text-sm">{project.nextAction}</p>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function ProjectDetail({
  project,
  runs,
  accessToken,
  onRun,
  onBack,
  onSave,
}: {
  project: AutomationProject
  runs: CommandState["runs"]
  accessToken: string
  onRun: (run: TestRun) => void
  onBack: () => void
  onSave: (project: AutomationProject) => void
}) {
  const [draft, setDraft] = useState(project)
  const [tab, setTab] = useState("Overview")
  const workflow = draft.workflowKey ? WORKFLOWS[draft.workflowKey] : null
  const tabs = ["Overview", "Development milestones", "Workflow architecture", "Test console", "Test history", "Results and analytics", "Integration settings", "Documentation", "Activity history"]

  return (
    <section>
      <button type="button" className="text-sm text-[var(--reva-blue)]" onClick={onBack}>Back to projects</button>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">{draft.name}</h1>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">{statusLabel(draft.status)} · {projectProgress(draft)}% of milestones complete</p>
      <div className="mt-4 flex gap-2 overflow-x-auto">
        {tabs.map((item) => (
          <button key={item} type="button" className={`shrink-0 rounded-full px-3 py-2 text-sm ${tab === item ? "bg-[var(--surface-2)] text-[var(--reva-blue)]" : "text-[var(--ink-soft)]"}`} onClick={() => setTab(item)}>
            {item}
          </button>
        ))}
      </div>
      {tab === "Overview" ? (
        <div className="mt-4 grid gap-3">
          <label className="grid gap-1 text-sm">Name<input className={fieldClass} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
          <label className="grid gap-1 text-sm">Description<textarea className={fieldClass + " h-24 py-2"} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
          <label className="grid gap-1 text-sm">Business objective<textarea className={fieldClass + " h-24 py-2"} value={draft.objective} onChange={(event) => setDraft({ ...draft, objective: event.target.value })} /></label>
          <label className="grid gap-1 text-sm">Status
            <select className={fieldClass} value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as ProjectStatus })}>
              <option value="under_development">Under development</option>
              <option value="demo_passed">Passed demo testing</option>
              <option value="awaiting_integration">Awaiting external integration</option>
              <option value="production_ready">Production ready</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">Blockers<textarea className={fieldClass + " h-24 py-2"} value={draft.blockers} onChange={(event) => setDraft({ ...draft, blockers: event.target.value })} /></label>
          <label className="grid gap-1 text-sm">Notes<textarea className={fieldClass + " h-24 py-2"} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></label>
          <label className="grid gap-1 text-sm">Next recommended action<input className={fieldClass} value={draft.nextAction} onChange={(event) => setDraft({ ...draft, nextAction: event.target.value })} /></label>
          <button type="button" className="h-10 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => onSave(draft)}>Save project</button>
        </div>
      ) : null}
      {tab === "Development milestones" ? (
        <ul className="mt-4 grid gap-3">
          {draft.milestones.map((milestone) => (
            <li key={milestone.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={milestone.complete}
                  onChange={(event) => {
                    const complete = event.target.checked
                    setDraft({
                      ...draft,
                      milestones: draft.milestones.map((item) => item.id === milestone.id ? { ...item, complete, completedAt: complete ? new Date().toISOString() : null } : item),
                    })
                  }}
                />
                {milestone.name}
              </label>
              <textarea className={fieldClass + " mt-3 h-20 py-2"} value={milestone.notes} onChange={(event) => setDraft({ ...draft, milestones: draft.milestones.map((item) => item.id === milestone.id ? { ...item, notes: event.target.value } : item) })} />
              <button type="button" className="mt-3 text-sm text-[var(--reva-blue)]" onClick={() => setDraft({ ...draft, milestones: draft.milestones.map((item) => item.id === milestone.id ? { ...item, tasks: [...item.tasks, { id: crypto.randomUUID(), title: "New task", done: false }] } : item) })}>Add task</button>
              <ul className="mt-2 grid gap-2">
                {milestone.tasks.map((task) => (
                  <li key={task.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={task.done} onChange={(event) => setDraft({ ...draft, milestones: draft.milestones.map((item) => item.id === milestone.id ? { ...item, tasks: item.tasks.map((entry) => entry.id === task.id ? { ...entry, done: event.target.checked } : entry) } : item) })} />
                      <input className={fieldClass} value={task.title} onChange={(event) => setDraft({ ...draft, milestones: draft.milestones.map((item) => item.id === milestone.id ? { ...item, tasks: item.tasks.map((entry) => entry.id === task.id ? { ...entry, title: event.target.value } : entry) } : item) })} />
                    </label>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : null}
      {tab === "Development milestones" ? <button type="button" className="mt-4 h-10 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => onSave(draft)}>Save milestones</button> : null}
      {tab === "Workflow architecture" ? (
        <div className="mt-4 grid gap-3">
          {workflow ? (
            <>
              <p className="text-sm text-[var(--ink-soft)]">{workflow.trigger}</p>
              <p className="text-sm text-[var(--ink-soft)]">{workflow.auth}</p>
              {workflow.nodes.map((node) => (
                <article key={node.name} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
                  <h2 className="font-medium">{node.name}</h2>
                  <p className="mt-2 text-sm text-[var(--ink-soft)]">{node.role}</p>
                  <p className="mt-2 text-sm">External systems: {node.systems.length ? node.systems.join(", ") : "None"}</p>
                </article>
              ))}
              <ul className="grid gap-2 text-sm text-[var(--ink-soft)]">
                {workflow.limitations.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </>
          ) : <p className="text-sm text-[var(--ink-soft)]">No workflow export is attached to this project.</p>}
        </div>
      ) : null}
      {tab === "Test console" ? <TestConsole project={draft} accessToken={accessToken} onRun={onRun} /> : null}
      {tab === "Test history" || tab === "Activity history" ? (
        <div className="mt-4 grid gap-3 text-sm">
          {draft.historicalResults.map((item) => (
            <article key={item.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
              <p className="font-medium">{item.label}</p>
              <p className="mt-2 text-[var(--ink-soft)]">{item.detail}</p>
            </article>
          ))}
          {runs.length === 0 ? <p className="text-[var(--ink-soft)]">No dashboard test runs are stored.</p> : runs.map((run) => (
            <article key={run.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
              <p className="font-medium">{run.scenario} · {run.status}</p>
              <p className="mt-2 text-[var(--ink-soft)]">{run.validation}</p>
            </article>
          ))}
        </div>
      ) : null}
      {tab === "Results and analytics" ? <p className="mt-4 text-sm text-[var(--ink-soft)]">No dashboard result is stored. A passed result will appear only after a real run is validated.</p> : null}
      {tab === "Integration settings" ? <Integrations /> : null}
      {tab === "Documentation" ? <p className="mt-4 text-sm text-[var(--ink-soft)]">Workflow source: {workflow?.sourceFile ?? "No export imported."} Upload storage is not connected yet.</p> : null}
    </section>
  )
}

function TestConsole({ project, accessToken, onRun }: { project: AutomationProject; accessToken: string; onRun: (run: TestRun) => void }) {
  if (project.workflowKey === "dead-lead") return <DeadLeadLab accessToken={accessToken} projectId={project.id} onRun={onRun} />
  if (project.workflowKey === "acquisitions") return <AcquisitionsLab accessToken={accessToken} projectId={project.id} onRun={onRun} />
  return (
    <div className="mt-4 grid gap-3">
      <p className="text-sm text-[var(--ink-soft)]">Status: Not configured. A test is not marked passed from an HTTP response alone, and this console will not call n8n from the browser.</p>
      <button type="button" disabled className="h-10 w-fit rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-50">Run Test</button>
    </div>
  )
}

function TestingLab({
  projects,
  accessToken,
  onOpen,
  onRun,
}: {
  projects: AutomationProject[]
  accessToken: string
  onOpen: (id: string) => void
  onRun: (run: TestRun) => void
}) {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Testing Lab</h1>
      <DeadLeadLab accessToken={accessToken} projectId="dead-lead-reactivation" onRun={onRun} />
      <AcquisitionsLab accessToken={accessToken} projectId="acquisitions-call-analyst" onRun={onRun} />
      <div className="mt-6 grid gap-3">
        {projects.filter((project) => project.status !== "archived" && project.workflowKey !== "dead-lead" && project.workflowKey !== "acquisitions").map((project) => (
          <button key={project.id} type="button" className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-left" onClick={() => onOpen(project.id)}>
            <p className="font-medium">{project.name}</p>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">Not configured</p>
          </button>
        ))}
      </div>
    </section>
  )
}

function History({ state }: { state: CommandState }) {
  const dashboardRuns = state.runs.filter((run) => run.source === "dashboard")
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Execution History</h1>
      {dashboardRuns.length === 0 ? <p className="mt-3 text-sm text-[var(--ink-soft)]">No dashboard executions are stored.</p> : dashboardRuns.map((run) => (
        <article key={run.id} className="mt-3 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
          <p className="font-medium">{run.scenario} · {run.status}</p>
          <p className="mt-1 text-[var(--ink-soft)]">{run.validation}</p>
        </article>
      ))}
      <div className="mt-4 grid gap-3">
        {state.projects.flatMap((project) => project.historicalResults.map((item) => (
          <article key={item.id} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm">
            <p className="font-medium">{project.name}</p>
            <p className="mt-1">{item.label}</p>
            <p className="mt-1 text-[var(--ink-soft)]">{item.detail}</p>
          </article>
        )))}
      </div>
    </section>
  )
}

function Integrations() {
  return (
    <section className="mt-4 grid gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Integrations</h1>
      {[
        ["n8n connection", "The Dead Lead host is https://n8n-sen.revaglobal.ai. The production webhook is not registered until the V1.2 workflow is active."],
        ["Acquisitions transcript webhook", "V2 path: POST /webhook/five9/acquisitions/v2/transcript-ready. Header: X-REVA-ANALYSIS-KEY. The secret stays on the server. The workflow is not live until it is imported and activated."],
        ["Acquisitions synthetic events", "V2 path: POST /webhook/five9/acquisitions/v2/test-event. The relay still needs an HTTPS backend that n8n can reach. Localhost is not reachable from n8n."],
        ["Dead lead dashboard webhook", "Path confirmed: POST /webhook/dead-lead-reactivation/test. Header: X-REVA-REACTIVATION-KEY. The secret stays on the server. The workflow is not live until it is imported and activated."],
        ["Five9", "Not connected. Administrator access is still required. A synthetic event test does not change this."],
        ["OpenRouter", "Not verified from this app. Credential status was not checked against n8n."],
        ["Email Assistant", "Existing module. Sync write-back is still incomplete."],
      ].map(([title, detail]) => (
        <article key={title} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <h2 className="font-medium">{title}</h2>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">{detail}</p>
        </article>
      ))}
    </section>
  )
}

function Docs({ projects, onOpen }: { projects: AutomationProject[]; onOpen: (id: string) => void }) {
  const items = useMemo(() => projects.filter((project) => project.workflowKey), [projects])
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Documentation</h1>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">Imported workflow exports are stored in the project docs folder. File upload is not connected yet.</p>
      <ul className="mt-4 grid gap-2 text-sm">
        {items.map((project) => (
          <li key={project.id}>
            <button type="button" className="text-[var(--reva-blue)]" onClick={() => onOpen(project.id)}>{project.name}</button>
            <span className="text-[var(--ink-soft)]"> · {project.workflowVersion}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
