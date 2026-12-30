import { describe, expect, it } from 'vitest';
import { INITIAL_TEAM } from './initialTeam.ts';
import { findTeamProblems, type Employee, type Team } from './team.ts';

const recruit: Employee = {
  kind: 'agent',
  id: 'agent-09',
  displayName: 'Example Recruit',
  role: 'Junior Researcher',
  departmentId: 'research',
  workstationId: 'research-2',
  avatarId: 'paul',
  responsibilities: ['Summarise synthetic examples'],
  active: true,
};
const withRecruit = (changes: Partial<Employee>): Team => ({
  ...INITIAL_TEAM,
  employees: [...INITIAL_TEAM.employees, { ...recruit, ...changes }],
});

describe('initial team', () => {
  it('has the seven approved employees with stable IDs', () => {
    expect(
      INITIAL_TEAM.employees.map((employee) => [
        employee.id,
        employee.displayName,
        employee.role,
        employee.departmentId,
      ]),
    ).toEqual([
      ['agent-01', 'Sophie', 'Chief of Staff', 'operations'],
      ['agent-02', 'Will', 'Financial Analyst', 'finance'],
      ['agent-03', 'Julia', 'Academic Advisor', 'education'],
      ['agent-04', 'Alex', 'IT & Cybersecurity Specialist', 'cybersecurity'],
      ['agent-05', 'Paul', 'Research Analyst', 'research'],
      ['agent-07', 'Daniel', 'Software & Game Developer', 'development'],
      ['agent-08', 'Charlotte', 'Language & Cultural Specialist', 'languages'],
    ]);
  });

  it('keeps the human CEO separate from the employees', () => {
    const { ceo, employees } = INITIAL_TEAM;
    expect(ceo).toMatchObject({
      kind: 'human',
      displayName: 'João Macedo',
      role: 'CEO & Founder',
    });
    expect(employees.every(({ kind }) => kind === 'agent')).toBe(true);
    expect(employees.map(({ id }) => id)).not.toContain(ceo.id);
  });

  it('gives each of the seven departments one employee', () => {
    const staffed = INITIAL_TEAM.employees.map((one) => one.departmentId);
    const departments = INITIAL_TEAM.departments.map(({ id }) => id);
    expect(departments).toHaveLength(7);
    expect(staffed.toSorted()).toEqual(departments.toSorted());
  });

  it('gives Sophie reminders, schedules and itineraries', () => {
    const sophie = INITIAL_TEAM.employees[0]!;
    const text = sophie.responsibilities.join(' ');
    for (const word of ['reminders', 'schedules', 'itineraries']) {
      expect(text).toContain(word);
    }
  });

  it('has no problems', () => {
    expect(findTeamProblems(INITIAL_TEAM)).toEqual([]);
  });
});

describe('findTeamProblems', () => {
  it('accepts another employee in an existing department', () => {
    expect(findTeamProblems(withRecruit({}))).toEqual([]);
  });

  it('accepts a new department with an employee', () => {
    const team = withRecruit({ departmentId: 'example', workstationId: 'e-1' });
    const example = {
      id: 'example',
      name: 'Example',
      description: '',
      active: true,
    };
    expect(
      findTeamProblems({
        ...team,
        departments: [...team.departments, example],
      }),
    ).toEqual([]);
  });

  it.each<[string, Partial<Employee>, string]>([
    ['a used ID', { id: 'agent-02' }, 'Person ID used twice: agent-02'],
    ["the CEO's ID", { id: 'ceo' }, 'Person ID used twice: ceo'],
    [
      'a taken workstation',
      { workstationId: 'research-1' },
      'Workstation used twice: research-1',
    ],
    [
      'an unknown department',
      { departmentId: 'none' },
      'Unknown department for agent-09: none',
    ],
    ['a blank name', { displayName: ' ' }, 'Incomplete profile: agent-09'],
    [
      'no responsibilities',
      { responsibilities: [] },
      'No responsibilities: agent-09',
    ],
  ])('reports %s', (_, changes, problem) => {
    expect(findTeamProblems(withRecruit(changes))).toEqual([problem]);
  });

  it('reports a repeated department ID', () => {
    const { departments } = INITIAL_TEAM;
    expect(
      findTeamProblems({
        ...INITIAL_TEAM,
        departments: [...departments, departments[0]!],
      }),
    ).toEqual(['Department ID used twice: operations']);
  });
});
