// Who works in the office. This is descriptive data only: it grants no
// permissions and selects no model.

export interface Department {
  /** Stable ID, independent of the displayed name. */
  id: string;
  name: string;
  description: string;
  active: boolean;
}

/** A fictional AI employee. */
export interface Employee {
  kind: 'agent';
  /** Stable ID, independent of the displayed name. Never reused. */
  id: string;
  displayName: string;
  role: string;
  departmentId: string;
  workstationId: string;
  /** The 3D character, by its name in the character file. */
  avatarId: string;
  /** In English. Can be empty if there are Portuguese ones. */
  responsibilities: readonly string[];
  responsibilitiesPt?: readonly string[];
  /** Languages to learn with this employee, as ISO 639 codes. */
  teaches?: readonly string[];
  active: boolean;
}

/** The human owner. Not an employee, so never given tasks by the queue. */
export interface Ceo {
  kind: 'human';
  id: string;
  displayName: string;
  role: string;
  workstationId: string;
  /** The 3D character, by its name in the character file. */
  avatarId: string;
}

export interface Team {
  ceo: Ceo;
  departments: readonly Department[];
  employees: readonly Employee[];
}

/** What is missing in one language is shown in the other. */
export function responsibilitiesIn(
  {
    responsibilities,
    responsibilitiesPt = [],
  }: Pick<Employee, 'responsibilities' | 'responsibilitiesPt'>,
  language: 'en' | 'pt',
): readonly string[] {
  const [first, second] =
    language === 'pt'
      ? [responsibilitiesPt, responsibilities]
      : [responsibilities, responsibilitiesPt];
  return first.length > 0 ? first : second;
}

/** Lists what is wrong with a team, for example after adding someone. */
export function findTeamProblems(team: Team): string[] {
  const { ceo, departments, employees } = team;
  const people = [ceo, ...employees];
  const departmentIds = new Set(departments.map(({ id }) => id));
  const problems = [
    ...repeated(departments.map(({ id }) => id)).map(
      (id) => `Department ID used twice: ${id}`,
    ),
    ...repeated(people.map(({ id }) => id)).map(
      (id) => `Person ID used twice: ${id}`,
    ),
    ...repeated(people.map(({ workstationId }) => workstationId)).map(
      (id) => `Workstation used twice: ${id}`,
    ),
  ];
  for (const { id, name } of departments) {
    if (!id.trim() || !name.trim()) {
      problems.push(`Department without ID or name: ${id || name}`);
    }
  }
  for (const { id, displayName, role, workstationId, avatarId } of people) {
    const required = [id, displayName, role, workstationId, avatarId];
    if (!required.every((text) => text.trim())) {
      problems.push(`Incomplete profile: ${id || displayName}`);
    }
  }
  for (const employee of employees) {
    const { id, departmentId } = employee;
    if (!departmentIds.has(departmentId)) {
      problems.push(`Unknown department for ${id}: ${departmentId}`);
    }
    if (!responsibilitiesIn(employee, 'en').some((text) => text.trim())) {
      problems.push(`No responsibilities: ${id}`);
    }
  }
  return problems;
}

function repeated(ids: readonly string[]): string[] {
  return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
}
