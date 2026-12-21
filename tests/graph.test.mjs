import assert from 'node:assert/strict';
import test from 'node:test';
import { graphEdges } from '../src/graph.ts';
import { buildBacklinks } from '../src/plan.ts';
import { snapshot } from './export-fixture.mjs';

test('graph preserves source IDs, removes reverse duplicates, loops and non-note targets',()=>{
	const {notes}=snapshot(['Home','A/Overview','B/Overview','MOC/Node.js','Isolated']);
	const refs=[[1,2,0],[0],[3],[],[]];
	notes.forEach((n,i)=>{n.references=refs[i].map(j=>({target:notes[j].path}));});
	notes[0].references.push({target:'attachment.png'},{target:null});
	assert.deepEqual(graphEdges(notes,buildBacklinks(notes)).sort(),[[0,1],[0,2],[2,3]]);
	assert.deepEqual(graphEdges(notes,new Map()),[]);
});
