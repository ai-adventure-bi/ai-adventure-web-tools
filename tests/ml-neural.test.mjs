import test from 'node:test';
import assert from 'node:assert/strict';
import * as tf from '@tensorflow/tfjs';
import {trainHead,predictNeural,exportNeural,restoreHead} from '../ml-preview/neural-engine.js';
import {encodeEmbedding,decodeEmbedding,normalizeEmbedding,weightShapes,decodeWeight,ENGINE,splitExamples} from '../ml-preview/neural-format.js';
import {validateDataset} from '../web-hq/server/studio-ml.mjs';
import {randomUUID} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
test('actual TensorFlow.js training, held-out examples, and weight roundtrip',async()=>{
 await tf.setBackend('cpu');
 const dim=8,classes=[0,1].map(label=>({id:randomUUID(),name:label?'Class 1':'Background noise',examples:Array.from({length:20},(_,i)=>normalizeEmbedding(Array.from({length:dim},(_,j)=>j===label?1:(i%5-2)*.01)))}));
 const split=splitExamples(classes,.2);assert.equal(split.test.length,8);assert.equal(split.train.length,32);
 const epochs=[];
 const trained=await trainHead(tf,dim,'sound',classes,{epochs:20,learningRate:.01,batchSize:8},p=>epochs.push(p));
 assert.equal(epochs.length,20);assert.equal(trained.validationCount,8);assert.ok(trained.accuracy>.9);
 const before=await predictNeural(trained,classes[1].examples[0]);assert.equal(before.scores[0].name,'Class 1');
 const saved=await exportNeural(trained);assert.equal(saved.weights.length,4);
 weightShapes(dim,2).forEach((shape,i)=>assert.equal(decodeWeight(saved.weights[i],shape.reduce((a,b)=>a*b)).length,shape.reduce((a,b)=>a*b)));
 const restored=restoreHead(tf,dim,'sound',classes,saved);const after=await predictNeural(restored,classes[1].examples[0]);
 assert.ok(Math.abs(before.scores[0].score-after.scores[0].score)<1e-6);
 const preview='data:image/jpeg;base64,/9j/2Q==';
 const data={id:randomUUID(),title:'Neural group',mode:'sound',version:4,engine:ENGINE.sound,dim,trained:true,neural:saved,classes:classes.map(c=>({...c,examples:c.examples.map(encodeEmbedding),previews:c.examples.map(()=>preview)}))};
 assert.equal(validateDataset(data,fail).neural.weights[0],saved.weights[0]);assert.equal(decodeEmbedding(data.classes[0].examples[0],dim).length,dim);
 assert.throws(()=>validateDataset({...data,neural:{...saved,weights:['AA==',...saved.weights.slice(1)]}},fail),{status:400});
 trained.dispose();restored.dispose();
});
test('cancels real training and rejects incompatible features',async()=>{
 const classes=[0,1].map(i=>({id:String(i),name:i?'Target':'Background noise',examples:Array(10).fill(i?[0,1]:[1,0])}));
 await assert.rejects(trainHead(tf,2,'sound',classes,{epochs:5},()=>{},()=>true),/cancelled/);
 await assert.rejects(trainHead(tf,3,'sound',classes),/valid samples/);
});

test('eight samples and a unique background class are required', async()=>{
 const make=(name,n)=>({id:name,name,examples:Array(n).fill([1,0])});
 await assert.rejects(trainHead(tf,2,'image',[make('A',7),make('B',8)]),/at least 8/);
 await assert.rejects(trainHead(tf,2,'sound',[make('Clap',8),make('Whistle',8)]),/Background noise/);
 await assert.rejects(trainHead(tf,2,'sound',[make('Background noise',8),make(' background noise ',8)]),/exactly one/);
});
