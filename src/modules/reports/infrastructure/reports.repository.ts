import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { TenantContext } from "@/shared/auth/tenant-context";
import type { Tx } from "@/shared/db/client";
import {
  attendanceRecords,
  auditLogs,
  branches,
  classes,
  classSessions,
  students,
  subjects,
  teachers,
  timetableSlots,
  type AttendanceStatus,
  type SessionStatus,
} from "@/shared/db/schema";
import { ZERO_COUNTS, type StatusCounts } from "../domain/attendance-rates";
import type { AbsenceMark } from "../domain/contact-list";

/**
 * Reports aggregate in SQL (PROJECT_PLAN Phase 8 prompt). A term's attendance for one
 * branch is hundreds of thousands of rows; the percentages themselves are computed by
 * the pure functions in `domain/attendance-rates.ts` from the counts returned here,
 * so the arithmetic stays tested and the database only does what it is good at.
 *
 * Every query joins `class_sessions` and excludes cancelled ones: a lesson that never
 * happened must not count against a student's attendance.
 */

export type DateRange = { from: string; to: string };

function inRange(range: DateRange) {
  return and(
    gte(classSessions.sessionDate, range.from),
    lte(classSessions.sessionDate, range.to),
    eq(classSessions.status, "completed"),
  );
}

// --- per student --------------------------------------------------------------

export type StudentAttendanceRow = {
  studentId: string;
  studentCode: string;
  fullName: string;
  classId: string;
  className: string;
  parentPhone: string;
  counts: StatusCounts;
};

/** Status counts per student across a date range, for one class or a whole branch. */
export async function countByStudent(
  _ctx: TenantContext,
  tx: Tx,
  range: DateRange,
  classId?: string,
): Promise<StudentAttendanceRow[]> {
  const where = [inRange(range)];
  if (classId) where.push(eq(classSessions.classId, classId));

  const rows = await tx
    .select({
      studentId: students.id,
      studentCode: students.studentCode,
      fullName: students.fullName,
      classId: classes.id,
      className: classes.name,
      parentPhone: students.parentPhone,
      status: attendanceRecords.status,
      total: sql<number>`count(*)::int`,
    })
    .from(attendanceRecords)
    .innerJoin(classSessions, eq(classSessions.id, attendanceRecords.sessionId))
    .innerJoin(students, eq(students.id, attendanceRecords.studentId))
    .innerJoin(classes, eq(classes.id, classSessions.classId))
    .where(and(...where))
    .groupBy(
      students.id,
      students.studentCode,
      students.fullName,
      classes.id,
      classes.name,
      students.parentPhone,
      attendanceRecords.status,
    );

  const byStudent = new Map<string, StudentAttendanceRow>();
  for (const row of rows) {
    const entry =
      byStudent.get(row.studentId) ??
      ({
        studentId: row.studentId,
        studentCode: row.studentCode,
        fullName: row.fullName,
        classId: row.classId,
        className: row.className,
        parentPhone: row.parentPhone,
        counts: { ...ZERO_COUNTS },
      } satisfies StudentAttendanceRow);

    entry.counts[row.status] += row.total;
    byStudent.set(row.studentId, entry);
  }

  return [...byStudent.values()].sort((a, b) => a.fullName.localeCompare(b.fullName, "ar"));
}

// --- the class matrix ---------------------------------------------------------

export type MatrixCell = {
  studentId: string;
  /** The SESSION, not the day: a day with two periods has two cells (2026-09-24). */
  sessionId: string;
  status: AttendanceStatus;
};

export type MatrixSessionColumn = {
  sessionId: string;
  sessionDate: string;
  periodNumber: number;
  subjectName: string;
  /** A cancelled lesson gets a column and no marks — it is why the day looks empty. */
  status: SessionStatus;
};

/**
 * Students × LESSONS for one class (rule 10.7), as flat cells the view pivots.
 *
 * It used to be students × days, with one cell holding the worst status of the day.
 * The centre's own paper register has a sub-column per period under each date, and a
 * boy who attends first period and skips second is the exact case the fold hid
 * (photographs, 2026-09-24).
 */
export async function classMatrix(
  _ctx: TenantContext,
  tx: Tx,
  classId: string,
  range: DateRange,
): Promise<{ cells: MatrixCell[]; columns: MatrixSessionColumn[] }> {
  const sessions = await tx
    .select({
      sessionId: classSessions.id,
      sessionDate: classSessions.sessionDate,
      periodNumber: classSessions.periodNumber,
      subjectName: classSessions.subjectName,
      status: classSessions.status,
    })
    .from(classSessions)
    .where(and(eq(classSessions.classId, classId), inRange(range)))
    .orderBy(asc(classSessions.sessionDate), asc(classSessions.periodNumber));

  if (sessions.length === 0) return { cells: [], columns: [] };

  const cells = await tx
    .select({
      studentId: attendanceRecords.studentId,
      sessionId: attendanceRecords.sessionId,
      status: attendanceRecords.status,
    })
    .from(attendanceRecords)
    .where(
      inArray(
        attendanceRecords.sessionId,
        sessions.map((session) => session.sessionId),
      ),
    );

  return { cells, columns: sessions };
}

// --- the branch dashboard -----------------------------------------------------

export type DayPulse = {
  sessionsPlanned: number;
  sessionsDone: number;
  sessionsCancelled: number;
  counts: StatusCounts;
};

/**
 * Today at a glance (rule 10.7). "Planned" is how many periods the weekly timetable
 * holds for today; "done" is how many actually have a register. The two come from
 * different tables on purpose — the gap between them is the number the branch admin
 * is looking at this screen to find.
 */
export async function todayPulse(
  _ctx: TenantContext,
  tx: Tx,
  date: string,
  dayOfWeek: number,
): Promise<DayPulse> {
  const [planned] = await tx
    .select({ total: sql<number>`count(*)::int` })
    .from(timetableSlots)
    .where(and(eq(timetableSlots.dayOfWeek, dayOfWeek), eq(timetableSlots.isActive, true)));

  const sessions = await tx
    .select({ status: classSessions.status, total: sql<number>`count(*)::int` })
    .from(classSessions)
    .where(eq(classSessions.sessionDate, date))
    .groupBy(classSessions.status);

  const marks = await tx
    .select({ status: attendanceRecords.status, total: sql<number>`count(*)::int` })
    .from(attendanceRecords)
    .innerJoin(classSessions, eq(classSessions.id, attendanceRecords.sessionId))
    .where(and(eq(classSessions.sessionDate, date), eq(classSessions.status, "completed")))
    .groupBy(attendanceRecords.status);

  const counts = { ...ZERO_COUNTS };
  for (const mark of marks) counts[mark.status] += mark.total;

  return {
    sessionsPlanned: planned?.total ?? 0,
    sessionsDone: sessions.find((row) => row.status === "completed")?.total ?? 0,
    sessionsCancelled: sessions.find((row) => row.status === "cancelled")?.total ?? 0,
    counts,
  };
}

// --- the super admin's branch comparison --------------------------------------

export type BranchComparisonRow = {
  branchId: string;
  branchName: string;
  sessions: number;
  payrollPiasters: number;
  counts: StatusCounts;
};

/** One row per branch: sessions, payroll and attendance over a range (rule 10.7). */
export async function compareBranches(
  _ctx: TenantContext,
  tx: Tx,
  range: DateRange,
): Promise<BranchComparisonRow[]> {
  const sessionTotals = await tx
    .select({
      branchId: classSessions.branchId,
      branchName: branches.name,
      sessions: sql<number>`count(*)::int`,
      payrollPiasters: sql<number>`coalesce(sum(${classSessions.rateAppliedPiasters}), 0)::int`,
    })
    .from(classSessions)
    .innerJoin(branches, eq(branches.id, classSessions.branchId))
    .where(inRange(range))
    .groupBy(classSessions.branchId, branches.name)
    .orderBy(asc(branches.name));

  const markTotals = await tx
    .select({
      branchId: classSessions.branchId,
      status: attendanceRecords.status,
      total: sql<number>`count(*)::int`,
    })
    .from(attendanceRecords)
    .innerJoin(classSessions, eq(classSessions.id, attendanceRecords.sessionId))
    .where(inRange(range))
    .groupBy(classSessions.branchId, attendanceRecords.status);

  return sessionTotals.map((row) => {
    const counts = { ...ZERO_COUNTS };
    for (const mark of markTotals.filter((m) => m.branchId === row.branchId)) {
      counts[mark.status] += mark.total;
    }
    return { ...row, counts };
  });
}

// --- shared lookups -----------------------------------------------------------

export async function listReportClasses(
  _ctx: TenantContext,
  tx: Tx,
  branchId: string,
): Promise<{ id: string; name: string }[]> {
  return tx
    .select({ id: classes.id, name: classes.name })
    .from(classes)
    .where(and(eq(classes.branchId, branchId), eq(classes.isActive, true)))
    .orderBy(asc(classes.name));
}

export type AbsenceDate = { sessionDate: string; status: AttendanceStatus; notes: string | null };

/** The days one student missed, for their profile and the public lookup. */
export async function listAbsenceDates(
  _ctx: TenantContext,
  tx: Tx,
  studentId: string,
  range: DateRange,
): Promise<AbsenceDate[]> {
  return tx
    .select({
      sessionDate: classSessions.sessionDate,
      status: attendanceRecords.status,
      notes: attendanceRecords.notes,
    })
    .from(attendanceRecords)
    .innerJoin(classSessions, eq(classSessions.id, attendanceRecords.sessionId))
    .where(
      and(
        eq(attendanceRecords.studentId, studentId),
        inRange(range),
        inArray(attendanceRecords.status, ["absent", "late"]),
      ),
    )
    .orderBy(desc(classSessions.sessionDate));
}

export type OpenRegister = {
  slotId: string;
  classId: string;
  className: string;
  subjectName: string;
  teacherName: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
};

/**
 * Today's periods that nobody has marked yet
 * (docs/internal/PRODUCT-REVIEW-2026-09.md, finding 3).
 *
 * The dashboard already counted these — "متبقية 1" — and a count is not something anyone
 * can act on. This returns the rows themselves so the screen can say which class, which
 * period and which teacher, and link straight into the register.
 *
 * A slot is open when no session for it exists today, or one exists and has no marks. A
 * cancelled session is NOT open: it was dealt with, and putting it back on the morning's
 * list would teach people to ignore the list.
 */
export async function openRegistersToday(
  _ctx: TenantContext,
  tx: Tx,
  date: string,
  dayOfWeek: number,
): Promise<OpenRegister[]> {
  const marked = tx
    .select({ slotId: classSessions.timetableSlotId })
    .from(classSessions)
    .where(
      and(
        eq(classSessions.sessionDate, date),
        sql`${classSessions.timetableSlotId} is not null`,
        sql`(${classSessions.status} = 'cancelled' or exists (
          select 1 from attendance_records ar where ar.session_id = ${classSessions.id}
        ))`,
      ),
    );

  return tx
    .select({
      slotId: timetableSlots.id,
      classId: timetableSlots.classId,
      className: classes.name,
      subjectName: subjects.name,
      teacherName: teachers.fullName,
      periodNumber: timetableSlots.periodNumber,
      startTime: timetableSlots.startTime,
      endTime: timetableSlots.endTime,
    })
    .from(timetableSlots)
    .innerJoin(classes, eq(classes.id, timetableSlots.classId))
    .innerJoin(teachers, eq(teachers.id, timetableSlots.teacherId))
    .innerJoin(subjects, eq(subjects.id, timetableSlots.subjectId))
    .where(
      and(
        eq(timetableSlots.dayOfWeek, dayOfWeek),
        eq(timetableSlots.isActive, true),
        sql`${timetableSlots.id} not in ${marked}`,
      ),
    )
    .orderBy(asc(timetableSlots.periodNumber), asc(classes.name));
}

// --- today's absences, for the office to ring ---------------------------------

/**
 * Every absence and late recorded TODAY, with the period it happened in and how many
 * times that student has been absent this month (P4b).
 *
 * One row per mark, not per student: the grouping into families is pure and lives in
 * `domain/contact-list.ts`, where it is tested without a database.
 *
 * `class_sessions.subject_name` rather than a join to `subjects`: an extra session may
 * name a subject that no longer exists in the list, and the register the parent is being
 * rung about should say what the register said.
 */
export async function absencesOn(
  _ctx: TenantContext,
  tx: Tx,
  date: string,
  monthStart: string,
): Promise<AbsenceMark[]> {
  const monthly = tx.$with("monthly").as(
    tx
      .select({
        studentId: attendanceRecords.studentId,
        total: sql<number>`count(*)::int`.as("total"),
      })
      .from(attendanceRecords)
      .innerJoin(classSessions, eq(classSessions.id, attendanceRecords.sessionId))
      .where(
        and(
          eq(attendanceRecords.status, "absent"),
          eq(classSessions.status, "completed"),
          gte(classSessions.sessionDate, monthStart),
          lte(classSessions.sessionDate, date),
        ),
      )
      .groupBy(attendanceRecords.studentId),
  );

  const rows = await tx
    .with(monthly)
    .select({
      studentId: students.id,
      studentCode: students.studentCode,
      fullName: students.fullName,
      className: classes.name,
      parentPhone: students.parentPhone,
      status: attendanceRecords.status,
      subjectName: classSessions.subjectName,
      periodNumber: classSessions.periodNumber,
      monthAbsences: sql<number>`coalesce(${monthly.total}, 0)::int`,
    })
    .from(attendanceRecords)
    .innerJoin(classSessions, eq(classSessions.id, attendanceRecords.sessionId))
    .innerJoin(students, eq(students.id, attendanceRecords.studentId))
    .innerJoin(classes, eq(classes.id, classSessions.classId))
    .leftJoin(monthly, eq(monthly.studentId, students.id))
    .where(
      and(
        eq(classSessions.sessionDate, date),
        eq(classSessions.status, "completed"),
        inArray(attendanceRecords.status, ["absent", "late"]),
        // A student who has left is not somebody the office rings about today.
        eq(students.status, "active"),
      ),
    );

  return rows.map((row) => ({
    studentId: row.studentId,
    studentCode: row.studentCode,
    fullName: row.fullName,
    className: row.className,
    parentPhone: row.parentPhone,
    status: row.status === "late" ? "late" : "absent",
    subjectName: row.subjectName,
    periodNumber: row.periodNumber,
    monthAbsences: row.monthAbsences,
  }));
}

/**
 * When each of these students' parents was last contacted, from the audit log (P4a).
 *
 * The log is the only record there is — nothing else in the product knows that a message
 * was ever opened — and reading it back is what stops the office ringing the same family
 * twice in a morning.
 */
export async function lastContactedAt(
  _ctx: TenantContext,
  tx: Tx,
  studentIds: string[],
): Promise<Map<string, Date>> {
  if (studentIds.length === 0) return new Map();

  const rows = await tx
    .select({
      studentId: auditLogs.entityId,
      at: sql<Date>`max(${auditLogs.createdAt})`,
    })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.action, "contact"),
        eq(auditLogs.entity, CONTACT_ENTITY),
        inArray(auditLogs.entityId, studentIds),
      ),
    )
    .groupBy(auditLogs.entityId);

  return new Map(rows.flatMap((row) => (row.studentId ? [[row.studentId, new Date(row.at)]] : [])));
}

/** The audit entity a contact is written under. One constant, read and written here. */
export const CONTACT_ENTITY = "student.contact";

// --- the centre's money, by branch --------------------------------------------

export type BranchMoneyRow = {
  branchId: string;
  branchName: string;
  billedPiasters: number;
  discountedPiasters: number;
  collectedPiasters: number;
  outstandingPiasters: number;
  payrollComputedPiasters: number;
  payrollPaidPiasters: number;
};

/**
 * One row per branch for a month: what was billed and collected from families, and what
 * is owed to and paid out to teachers (docs/internal/ROADMAP.md, item 2).
 *
 * Summed in SQL, and OUTSTANDING is summed per invoice rather than from the totals — a
 * family that paid in advance must not quietly cover another family's arrears in the
 * figure the office chases. That is the same rule `domain/ledger.ts` states for one
 * branch, restated here because this query never loads the invoices themselves.
 *
 * Read under RLS like everything else: a branch admin who reached this would see one
 * row, their own. The permission check above keeps them out of the screen entirely.
 */
export async function moneyByBranch(_ctx: TenantContext, tx: Tx, period: string): Promise<BranchMoneyRow[]> {
  const rows = await tx.execute<{
    branch_id: string;
    branch_name: string;
    billed: number;
    discounted: number;
    collected: number;
    outstanding: number;
    payroll_computed: number;
    payroll_paid: number;
  }>(sql`
    with invoice_money as (
      select
        i.branch_id,
        sum(i.amount_piasters)::int as billed,
        sum(i.discount_piasters)::int as discounted,
        sum(coalesce(p.paid, 0))::int as collected,
        sum(greatest(i.amount_piasters - i.discount_piasters - coalesce(p.paid, 0), 0))::int as outstanding
      from invoices i
      left join (
        select invoice_id, sum(amount_piasters)::int as paid from payments group by invoice_id
      ) p on p.invoice_id = i.id
      where i.period = ${period}
      group by i.branch_id
    ),
    payroll_computed as (
      select branch_id, sum(rate_applied_piasters)::int as owed
      from class_sessions
      where status = 'completed'
        and session_date >= (${period} || '-01')::date
        and session_date < ((${period} || '-01')::date + interval '1 month')
      group by branch_id
    ),
    payroll_paid as (
      select branch_id, sum(amount_piasters)::int as paid
      from payroll_runs where period = ${period} group by branch_id
    )
    select
      b.id as branch_id,
      b.name as branch_name,
      coalesce(im.billed, 0) as billed,
      coalesce(im.discounted, 0) as discounted,
      coalesce(im.collected, 0) as collected,
      coalesce(im.outstanding, 0) as outstanding,
      coalesce(pc.owed, 0) as payroll_computed,
      coalesce(pp.paid, 0) as payroll_paid
    from branches b
    left join invoice_money im on im.branch_id = b.id
    left join payroll_computed pc on pc.branch_id = b.id
    left join payroll_paid pp on pp.branch_id = b.id
    where b.is_active
    order by b.name`);

  return rows.map((row) => ({
    branchId: row.branch_id,
    branchName: row.branch_name,
    billedPiasters: Number(row.billed),
    discountedPiasters: Number(row.discounted),
    collectedPiasters: Number(row.collected),
    outstandingPiasters: Number(row.outstanding),
    payrollComputedPiasters: Number(row.payroll_computed),
    payrollPaidPiasters: Number(row.payroll_paid),
  }));
}

// --- families who have asked not to be messaged -------------------------------

/**
 * The phone hashes, among these students', that have stopped messages
 * (`drizzle/0018`; docs/internal/MESSAGING-AND-FEES-PLAN.md, P4c step 2).
 *
 * The hash is computed in SQL from the same salt the portal uses, so the phone itself
 * never travels and one family is one answer however many children they have.
 */
export async function stoppedPhones(
  _ctx: TenantContext,
  tx: Tx,
  studentIds: string[],
  phoneSalt: string,
): Promise<Set<string>> {
  if (studentIds.length === 0) return new Set();

  const rows = await tx.execute<{ student_id: string }>(sql`
    select s.id as student_id
    from students s
    join parent_message_optouts o
      on o.parent_phone_hash = encode(digest(${phoneSalt} || ':' || s.parent_phone, 'sha256'), 'hex')
    where s.id in ${studentIds}`);

  return new Set(rows.map((row) => row.student_id));
}

/** Sets or clears one family's opt-out, from the office side. */
export async function setStoppedForStudent(
  _ctx: TenantContext,
  tx: Tx,
  studentId: string,
  phoneSalt: string,
  stop: boolean,
): Promise<boolean> {
  if (stop) {
    const inserted = await tx.execute<{ ok: boolean }>(sql`
      insert into parent_message_optouts (parent_phone_hash, source)
      select encode(digest(${phoneSalt} || ':' || s.parent_phone, 'sha256'), 'hex'), 'office'
      from students s where s.id = ${studentId}
      on conflict (parent_phone_hash) do nothing
      returning true as ok`);
    // Already stopped is success: the office asked for a state, not for a change.
    return inserted.length > 0 || (await isStopped(tx, studentId, phoneSalt));
  }

  const deleted = await tx.execute<{ ok: boolean }>(sql`
    delete from parent_message_optouts o
    using students s
    where s.id = ${studentId}
      and o.parent_phone_hash =
        encode(digest(${phoneSalt} || ':' || s.parent_phone, 'sha256'), 'hex')
    returning true as ok`);
  return deleted.length > 0 || !(await isStopped(tx, studentId, phoneSalt));
}

async function isStopped(tx: Tx, studentId: string, phoneSalt: string): Promise<boolean> {
  const rows = await tx.execute<{ stopped: boolean }>(sql`
    select exists (
      select 1 from students s
      join parent_message_optouts o
        on o.parent_phone_hash = encode(digest(${phoneSalt} || ':' || s.parent_phone, 'sha256'), 'hex')
      where s.id = ${studentId}
    ) as stopped`);
  return rows[0]?.stopped ?? false;
}
