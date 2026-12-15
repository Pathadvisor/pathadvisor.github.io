/* =========================================================
   Calendar files (.ics)
   Made in the browser: nothing is sent anywhere. The student
   opens the file, and their own calendar app adds it.
   Used by the Recruiting Radar (whole days) and "Pick a time".

   Use: CalendarFile.download('reminder.ics', CalendarFile.build('Pick a time', events));
   An event: { uid, date, minutes, title, text, remind }
     minutes  how long it lasts; leave it out for a whole day
     remind   how long before, in calendar code: 'PT30M' or 'P7D'
   ========================================================= */

const CalendarFile = (() => {
  const two = (n) => String(n).padStart(2, '0');
  const day = (d) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;
  // No time zone on purpose: 1 PM stays 1 PM wherever the student's calendar is.
  const time = (d) => `${day(d)}T${two(d.getHours())}${two(d.getMinutes())}00`;
  // Escape special characters and fold long lines.
  const clean = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const fold = (line) => line.match(/.{1,70}/g).join('\r\n ');

  function build(name, events) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//AI Advisor//${name}//EN`, 'CALSCALE:GREGORIAN'];
    events.forEach((e) => {
      const d = e.date;
      const when = e.minutes
        ? [`DTSTART:${time(d)}`, `DTEND:${time(new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes() + e.minutes))}`]
        : [`DTSTART;VALUE=DATE:${day(d)}`, `DTEND;VALUE=DATE:${day(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1))}`];
      lines.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${stamp}`, ...when,
        fold(`SUMMARY:${clean(e.title)}`),
        fold(`DESCRIPTION:${clean(e.text)}`),
        'BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${clean(e.title)}`), `TRIGGER:-${e.remind}`, 'END:VALARM',
        'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function download(filename, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return { build, download };
})();
