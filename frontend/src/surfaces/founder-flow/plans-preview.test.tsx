import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { PlansPreview } from './PlansPreview.js';
describe('plans preview',()=>{
 it('renders all actual plans and highlights only the middle one',()=>{
  const plans=['Founding backer','Creator plan','Backer plus'].map((title,i)=>({title,price:String(79+i*10),body:`Feature ${i+1}`,commitment:`Description ${i+1}`}));
  const {container}=render(<PlansPreview plans={plans}/>);
  expect(screen.getByRole('heading',{name:'Preorder now. Pay less.'})).toBeInTheDocument();
  expect(screen.getAllByRole('article')).toHaveLength(3);
  expect(container.querySelectorAll('[data-highlighted="true"]')).toHaveLength(1);
  expect(container.querySelector('[data-highlighted="true"]')).toHaveTextContent('Creator plan');
  expect(screen.getByText('Everything in Founding backer, plus:')).toBeInTheDocument();
  expect(screen.getByText('Feature 3')).toBeInTheDocument();
 });
 it('previews empty drafts without substituting example offers',()=>{
  const empty={title:'',price:'',body:'',commitment:''};
  render(<PlansPreview plans={[empty]}/>);
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getByRole('heading',{name:'Plan 1'})).toBeInTheDocument();
  expect(screen.queryByText('Founding backer')).not.toBeInTheDocument();
 });
});
