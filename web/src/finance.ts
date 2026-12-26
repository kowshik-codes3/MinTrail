export const formatDate = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format;

export const sampleDate = (month: number, day: number) => new Date(Date.UTC(2026, month - 1, day));
