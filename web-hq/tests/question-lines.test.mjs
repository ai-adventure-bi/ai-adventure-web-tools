import test from 'node:test';
import assert from 'node:assert/strict';
import {numberedCode,groundedAnswer} from '../server/question-lines.mjs';
test('line references use exact submitted code, not guessed offsets',()=>{
 const source='const speed=5;\n\nconst size=20;\nreturn size;',css='.ball {\n color: red;\n}';
 assert.equal(numberedCode(source).split('\n')[2],'3 | const size=20;');
 const answer=groundedAnswer(JSON.stringify({answer:'Change size and colour.',locations:[{file:'source',code:'const size=20;'},{file:'css',code:'color: red;'},{file:'source',code:'made up'}]}),source,css,'jsx');
 assert.match(answer,/App.jsx · line 3/);assert.match(answer,/styles.css · line 2/);assert.doesNotMatch(answer,/made up/);
 assert.match(groundedAnswer('Change `speed=5`.',source,css,'jsx'),/line 1/);
 assert.match(groundedAnswer('Change `size`.',source,css,'jsx'),/No exact code location/);
});
