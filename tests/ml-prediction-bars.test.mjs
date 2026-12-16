import test from 'node:test';
import assert from 'node:assert/strict';
import {renderPredictionBars} from '../ml-preview/prediction-bars.js';
test('class order and bar nodes remain stable as the strongest prediction changes',()=>{
 const document={createElement(){return {ownerDocument:document,children:[],dataset:{},style:{},append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;}};}};
 const root=document.createElement('div');
 const classes=[{id:'b',name:'Background noise'},{id:'c',name:'Clap'},{id:'w',name:'Whistle'}];
 renderPredictionBars(root,classes,[{id:'w',score:.8},{id:'c',score:.1},{id:'b',score:.1}]);
 const rows=[...root.children];
 assert.deepEqual(rows.map(r=>r.dataset.classId),['b','c','w']);
 assert.equal(rows[2].children[1].children[0].style.width,'80%');
 renderPredictionBars(root,classes,[{id:'c',score:.9},{id:'w',score:.07},{id:'b',score:.03}]);
 assert.ok(rows.every((r,i)=>r===root.children[i]));
 assert.equal(rows[1].children[0].children[1].textContent,'90%');
 assert.equal(rows[0].children[1].children[0].style.width,'3%');
});
