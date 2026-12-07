const formatter = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
});

export const formatTime = (iso: string | null) => (iso ? formatter.format(new Date(iso)) : '');
