import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PlansEditor } from './PlansEditor.js';
vi.mock('./FlowPage.js',()=>({HelpDrawer:({trigger}:{trigger:React.ReactNode})=>trigger,flowDirection:()=>1}));
vi.mock('./SupportBookReader.js',()=>({SupportBookReader:()=>null}));
const base={campaignId:'test',index:0,count:1,busy:false,error:null,onPatch:vi.fn(),onAdd:vi.fn(),onNext:vi.fn(),onMove:vi.fn(),onRemove:vi.fn(),onBack:vi.fn()};
const filled={title:'Starter',price:'25',afterLaunchPrice:'40',body:'Access\nUpdates',commitment:'For early supporters',date:'March 2027'};
describe('plans editor',()=>{
 it('keeps Next disabled for incomplete plans and supports local preview',()=>{
  render(<PlansEditor {...base} card={{title:'',price:'',body:'',commitment:'',date:''}}/>);
  expect(screen.getByRole('button',{name:'Next'})).toBeDisabled();
  fireEvent.click(screen.getByRole('switch'));
  expect(screen.getByRole('heading',{name:'Preorder now. Pay less.'})).toBeInTheDocument();
  expect(screen.queryByRole('textbox',{name:'Plan name'})).not.toBeInTheDocument();
 });
 it('edits perks and calls the save continuation for a complete plan',()=>{
  render(<PlansEditor {...base} card={filled}/>);
  expect(screen.queryByRole('button',{name:'Remove feature 1'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Remove feature 2'}));
  expect(base.onPatch).toHaveBeenCalledWith({body:'Access'});
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(base.onNext).toHaveBeenCalled();
 });
 it('continues directly without asking for a delivery date',()=>{
  const next=vi.fn();
  render(<PlansEditor {...base} onNext={next} card={{...filled,date:''}}/>);
  fireEvent.click(screen.getByRole('button',{name:'Next'}));
  expect(screen.queryByLabelText('Plan delivery')).not.toBeInTheDocument();
  expect(next).toHaveBeenCalledOnce();
 });
 it('adds without requiring completed fields and shows all three cards',()=>{
  const add=vi.fn(),patch=vi.fn();
  const empty={title:'',price:'',body:'',commitment:'',date:''};
  const {rerender}=render(<PlansEditor {...base} card={empty} onAdd={add}/>);
  fireEvent.click(screen.getByRole('button',{name:'Add plan'}));
  expect(add).toHaveBeenCalledOnce();
  rerender(<PlansEditor {...base} card={empty} plans={[empty,empty,empty]} count={3} onPatchAt={patch}/>);
  expect(screen.getAllByRole('textbox',{name:'Plan name'})).toHaveLength(3);
  expect(screen.queryByRole('button',{name:'Add plan'})).not.toBeInTheDocument();
  fireEvent.change(screen.getAllByRole('textbox',{name:'Plan name'})[1]!,{target:{value:'Plus'}});
  expect(patch).toHaveBeenCalledWith(1,{title:'Plus'});
 });
 it('previews the entered name, price, perks and description and keeps edits on return',()=>{
  function DraftEditor(){
   const [draft,setDraft]=useState({...filled});
   return <PlansEditor {...base} card={draft} plans={[draft]} onPatch={patch=>setDraft(current=>({...current,...patch}))}/>;
  }
  render(<DraftEditor/>);
  fireEvent.change(screen.getByRole('textbox',{name:'Plan name'}),{target:{value:'Launch bundle'}});
  fireEvent.change(screen.getByRole('textbox',{name:'Plan price'}),{target:{value:'149'}});
  fireEvent.change(screen.getByRole('textbox',{name:'After launch price'}),{target:{value:'249.50'}});
  fireEvent.change(screen.getByRole('textbox',{name:'Feature 1'}),{target:{value:'Unlimited exports'}});
  fireEvent.change(screen.getByRole('textbox',{name:'Plan description'}),{target:{value:'For independent creators'}});
  const persistentToggle=screen.getByRole('switch',{name:'Preview Live'});
  expect(persistentToggle).not.toBeChecked();
  fireEvent.click(persistentToggle);
  expect(screen.getByRole('switch',{name:'Preview Live'})).toBe(persistentToggle);
  expect(screen.getByRole('heading',{name:'Launch bundle'})).toBeInTheDocument();
  expect(screen.getByText('$149')).toBeInTheDocument();
  expect(screen.getByText('$249.50')).toBeInTheDocument();
  expect(screen.getByText('Unlimited exports')).toBeInTheDocument();
  expect(screen.getByText('For independent creators',{selector:'.plans-preview__description'})).toBeInTheDocument();
  const toggle=screen.getByRole('switch',{name:'Preview Live'});
  expect(toggle).toBeChecked();
  fireEvent.click(toggle);
  expect(toggle).not.toBeChecked();
  expect(screen.queryByRole('heading',{name:'Preorder now. Pay less.'})).not.toBeInTheDocument();
  expect(screen.getByRole('textbox',{name:'Plan name'})).toHaveValue('Launch bundle');
  expect(screen.getByRole('textbox',{name:'After launch price'})).toHaveValue('249.50');
 });
});
