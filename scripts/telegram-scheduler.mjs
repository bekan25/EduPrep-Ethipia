const appUrl = process.env.APP_URL?.replace(/\/$/, '');
const jobSecret = process.env.TELEGRAM_JOB_SECRET;

if (!appUrl || !jobSecret) {
  console.error('APP_URL and TELEGRAM_JOB_SECRET are required.');
  process.exit(1);
}

const parts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Addis_Ababa',
  weekday: 'short',
  hour: '2-digit',
  hourCycle: 'h23',
}).formatToParts(new Date());
const value = (type) => parts.find((part) => part.type === type)?.value;
const weekday = value('weekday');
const hour = Number(value('hour'));

let job;
if (hour === 6) job = 'daily-quiz';
else if (hour === 17) job = 'daily-reminder';
else if (hour === 18 && weekday === 'Sun') job = 'weekly-leaderboard';
else {
  console.log('No Telegram job is scheduled for this Addis Ababa time.');
  process.exit(0);
}

const response = await fetch(new URL('/api/telegram/jobs/' + job, appUrl), {
  method: 'POST',
  headers: { 'x-telegram-job-secret': jobSecret },
  signal: AbortSignal.timeout(30_000),
});
const body = await response.text();
console.log('Telegram job:', job, 'HTTP:', response.status, 'response:', body.slice(0, 1000));
if (!response.ok) process.exit(1);
