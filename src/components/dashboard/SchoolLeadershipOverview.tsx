import { Link } from "react-router-dom";
import "./SchoolLeadershipOverview.css";

export type LeadershipSummary = {
  counts: Record<string, number>;
  attendance_by_day?: { date: string; present: number | string; total: number | string }[];
  by_grade?: { grade: string | null; students: number | string }[];
  average_grade?: number | null;
};

export function isSchoolLeadership(role?: string) {
  return role === "owner" || role === "master" || role === "admin";
}

const metricLinks = [
  ["students", "Learners", "students"], ["teachers", "Teachers", "teachers"],
  ["classes", "Classes", "classes"], ["subjects", "Subjects", "subjects"],
  ["assignments", "Assignments", "assignments"], ["exams", "Exams", "exams"],
  ["events", "Events", "events"], ["library_books", "Library books", "library"],
];
const shortcuts = [
  ["Learner directory", "students"], ["Mark attendance", "attendance"], ["View grades", "grades"],
  ["School calendar", "events"], ["Manage classes", "classes"], ["School settings", "settings"],
];

export function SchoolLeadershipOverview({ name, school, summary }: {
  name?: string; school: string | number; summary: LeadershipSummary;
}) {
  const lastAttendance = summary.attendance_by_day?.at(-1);
  const total = Number(lastAttendance?.total ?? 0);
  const present = Number(lastAttendance?.present ?? 0);
  const rate = total > 0 && Number.isFinite(present/total) ? Math.round((present/total)*100) : null;
  const average = Number.isFinite(summary.average_grade) ? summary.average_grade : null;
  const gradeRows = summary.by_grade?.filter(row => Number(row.students)>0).slice(0,8) ?? [];
  const firstLine = name ? "Welcome back, " + name : "School overview";

  return <div className="school-leadership-overview">
    <section className="slo-intro" aria-label="School overview">
      <div className="slo-kicker">School workspace</div>
      <h1>{firstLine}</h1>
      <p>Current school <strong>{school}</strong></p>
    </section>
    <section aria-labelledby="slo-counts">
      <h2 id="slo-counts">At a glance</h2>
      <div className="slo-grid slo-counts">
        {metricLinks.filter(([key])=>Object.prototype.hasOwnProperty.call(summary.counts,key)).map(([key,label,path])=>
          <Link className="slo-card slo-metric" key={key} to={"/dashboard/"+path}>
            <span>{label}</span><strong>{new Intl.NumberFormat().format(summary.counts[key])}</strong>
          </Link>)}
      </div>
    </section>
    <section aria-labelledby="slo-academic">
      <h2 id="slo-academic">Academic snapshot</h2>
      <div className="slo-grid slo-snapshot">
        <article className="slo-card">
          <h3>Latest attendance</h3>
          {rate===null ? <p>No attendance recorded yet.</p> : <>
            <div className="slo-value">{rate}%</div>
            <p>{present} of {total} present{lastAttendance?.date ? " · "+lastAttendance.date : ""}</p>
          </>}
          <Link to="/dashboard/attendance">Open attendance</Link>
        </article>
        <article className="slo-card">
          <h3>Average recorded grade</h3>
          {average==null ? <p>No marks recorded yet.</p> : <div className="slo-value">{average}%</div>}
          <Link to="/dashboard/grades">Open grades</Link>
        </article>
        <article className="slo-card">
          <h3>Learners by grade</h3>
          {gradeRows.length===0 ? <p>No grade placements recorded yet.</p> : <ul>{gradeRows.map(row=>
            <li key={row.grade??"unassigned"}><span>{row.grade||"Unassigned"}</span><strong>{row.students}</strong></li>)}</ul>}
          <Link to="/dashboard/students">Open learner directory</Link>
        </article>
      </div>
    </section>
    <section aria-labelledby="slo-actions">
      <h2 id="slo-actions">Quick actions</h2>
      <nav aria-label="School quick actions" className="slo-grid slo-actions">
        {shortcuts.map(([label,path]) => <Link className="slo-card" to={"/dashboard/"+path} key={path}>
          {label}<span aria-hidden="true">→</span>
        </Link>)}
      </nav>
    </section>
  </div>;
}
