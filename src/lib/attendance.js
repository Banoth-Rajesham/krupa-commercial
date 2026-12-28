const isSunday = day => new Date(`${day}T00:00:00Z`).getUTCDay() === 0;

export function holidayName(day, { holidays, rules }) {
  return holidays.find(h => h.day === day)?.name || (rules.sundayOff && isSunday(day) ? 'Sunday' : '');
}

// Absent is never saved. It is worked out: the day is over or closed, it was not a holiday, and there is no check-in.
export function statusOf(person, day, record, team) {
  if (record) return 'present';
  if (holidayName(day, team)) return 'holiday';
  if (person.left || day < person.since || day > team.today) return 'none';
  return day === team.today && !team.closed ? 'waiting' : 'absent';
}

export function daysOf(month) {
  const [year, number] = month.split('-').map(Number);
  return Array.from({ length: new Date(year, number, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

// The monthly salary in a month: the last one set by then, or the first one ever set for the months before it.
export function salaryOf(person, month) {
  const salaries = person.salaries ?? {};
  const months = Object.keys(salaries).sort();
  return salaries[months.filter(m => m <= month).pop() ?? months[0]] || 0;
}

export const dayPay = (person, month) => salaryOf(person, month) / daysOf(month).length;

// Present days and holidays are paid. Holidays still to come, or before the technician was added, are not.
export const isPaid = (person, day, status, team) => status === 'present' || (status === 'holiday' && !person.left && day >= person.since && day <= team.today);

// Every technician with the status of every day of the month, for the month page and the Excel.
export function monthRegister(people, records, month, team) {
  return people.map(person => {
    const days = daysOf(month).map(day => {
      const record = records.find(r => r.technicianId === person.id && r.day === day);
      const status = statusOf(person, day, record, team);
      return { day, record, status, pay: isPaid(person, day, status, team) ? dayPay(person, month) : 0 };
    });
    const count = status => days.filter(d => d.status === status).length;
    return { person, days, present: count('present'), absent: count('absent'), holidays: count('holiday'), salary: salaryOf(person, month), earned: Math.round(days.reduce((sum, d) => sum + d.pay, 0)) };
  });
}
