import { useState } from 'react';
import { Select } from 'radix-ui';
const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export function DetailsBirthday({value,onPick}:{value:string|null;onPick:(value:string|null)=>void}) {
  const [parts,setParts] = useState(() => value?.split('-') ?? ['','','']);
  const [year,month,day] = parts;
  const today = new Date();
  const latestYear = today.getFullYear()-18;
  const maxDay = month ? new Date(Number(year)||2000,Number(month),0).getDate() : 31;
  const change = (index:number,next:string) => {
    const updated = [...parts]; updated[index]=next;
    if(updated[1] && updated[2] && Number(updated[2])>new Date(Number(updated[0])||2000,Number(updated[1]),0).getDate()) updated[2]='';
    setParts(updated);
    if(updated.every(Boolean) && new Date(Number(updated[0])+18,Number(updated[1])-1,Number(updated[2])) <= today) onPick(updated.join('-'));
    else if(value) onPick(null);
  };
  const tooYoung = year && month && day && new Date(Number(year)+18,Number(month)-1,Number(day)) > today;
  const picker = (label:string,index:number,options:{value:string;label:string}[]) => <Select.Root value={parts[index]} onValueChange={next=>change(index,next)}>
    <Select.Trigger className="ff-birthday__trigger" aria-label={label}><Select.Value placeholder={label}/><Select.Icon className="ff-birthday__chevron"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 9 7 7 7-7"/></svg></Select.Icon></Select.Trigger>
    <Select.Portal><Select.Content className="ff-birthday__menu" position="popper" side="top" align="start" sideOffset={6} collisionPadding={12}>
      <Select.Viewport>{options.map(option=><Select.Item className="ff-birthday__option" key={option.value} value={option.value}><Select.ItemText>{option.label}</Select.ItemText></Select.Item>)}</Select.Viewport>
    </Select.Content></Select.Portal>
  </Select.Root>;
  return <div className="ff-hl__row ff-hl__row--dob">
    <span className="ff-hl__label">Birthdate:</span>
    <div className="ff-birthday" role="group" aria-label="Birthdate">
      {picker('Month',1,months.map((label,i)=>({label,value:String(i+1).padStart(2,'0')})))}
      {picker('Day',2,Array.from({length:maxDay},(_,i)=>({label:String(i+1),value:String(i+1).padStart(2,'0')})))}
      {picker('Year',0,Array.from({length:latestYear-1940+1},(_,i)=>({label:String(latestYear-i),value:String(latestYear-i)})))}
    </div>
    {tooYoung ? <span role="alert" className="ff-birthday__error">You must be at least 18.</span> : null}
  </div>;
}

