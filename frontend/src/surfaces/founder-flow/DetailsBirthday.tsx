import { useRef, useState } from 'react';
import { DateWheelSheet, daysIn, type WheelDate } from './DateWheelSheet.js';
const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];

/**
 * The birthdate: one field that opens the date on wheels (DateWheelSheet), a
 * sheet from the bottom of a phone and a card in the middle of a wider screen.
 */
export function DetailsBirthday({value,onPick}:{value:string|null;onPick:(value:string|null)=>void}) {
  const [parts,setParts] = useState(() => value?.split('-') ?? ['','','']);
  const [sheet,setSheet] = useState(false);
  const field = useRef<HTMLButtonElement>(null);
  const [year='',month='',day=''] = parts;
  const today = new Date();
  const latestYear = today.getFullYear()-18;
  const commit = (updated:string[]) => {
    if(updated[1] && updated[2] && Number(updated[2])>new Date(Number(updated[0])||2000,Number(updated[1]),0).getDate()) updated[2]='';
    setParts(updated);
    if(updated.every(Boolean) && new Date(Number(updated[0])+18,Number(updated[1])-1,Number(updated[2])) <= today) onPick(updated.join('-'));
    else if(value) onPick(null);
  };
  const tooYoung = year && month && day && new Date(Number(year)+18,Number(month)-1,Number(day)) > today;
  const adult = (date:WheelDate) => new Date(Number(date.year)+18,Number(date.month)-1,Number(date.day)) <= today;
  const complete = Boolean(year && month && day);
  const start:WheelDate = complete ? { year, month, day } : { year:String(latestYear-10), month:'01', day:'01' };
  if (Number(start.day) > daysIn(start.year,start.month)) start.day = String(daysIn(start.year,start.month)).padStart(2,'0');
  return <div className="ff-hl__row ff-hl__row--dob">
    <span className="ff-hl__label" id="ff-birthday-label">Birthdate (required)</span>
    <button ref={field} type="button" className="ff-birthday__field" aria-labelledby="ff-birthday-label ff-birthday-value" aria-haspopup="dialog" aria-expanded={sheet} data-placeholder={!complete || undefined} onClick={()=>setSheet(true)}>
      <span id="ff-birthday-value">{complete ? `${months[Number(month)-1]} ${Number(day)}, ${year}` : 'Select your birthdate'}</span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>
    </button>
    {tooYoung ? <span role="alert" className="ff-birthday__error">You must be at least 18.</span> : null}
    <DateWheelSheet origin={field} open={sheet} onOpenChange={setSheet} title="Your birthdate" initial={start} firstYear={1940} lastYear={latestYear}
      problem={date => adult(date) ? null : 'You must be at least 18.'}
      onSet={date => { setSheet(false); commit([date.year,date.month,date.day]); }} />
  </div>;
}
