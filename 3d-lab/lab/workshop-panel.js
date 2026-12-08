// Reuse the existing inputs/actions so classroom and teacher workflows keep their IDs.
export function mountWorkshopPanel(){
 const panel=document.querySelector('[data-panel="2"]'),ids=['undo','redo','objectList','duplicate','delete','radius','strength','brush','cloudSave','downloadProject','export','loadProject'];
 const nodes=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
 nodes.inspect=document.getElementById('inspect').closest('details');nodes.projectFile=document.getElementById('projectFile').closest('label');
 const transforms=[...panel.querySelectorAll('[data-transform]')],shapes=[...panel.querySelectorAll('[data-shape]')];
 panel.innerHTML=`<p class="eyebrow">03 / 3D WORKSHOP</p><div class="workshopHeading"><h2>The Workshop</h2><span id="saveState" class="saveState">Save your changes before leaving</span></div>
 <div class="row historyRow"><span data-slot="undo"></span><span data-slot="redo"></span><span data-slot="cloudSave"></span></div><button id="finishProject" class="primary wide">Finish & send to Print Room →</button><p id="submissionState" class="hint" role="status">Save project keeps your edits. Finish sends them to your teacher for printing.</p>
 <details id="accountProjects" hidden><summary>My Workshop models</summary>
 <a href="/web-hq/" target="_blank" rel="noopener" hidden>Sign in to Web HQ</a>
 <button type="button" data-refresh-models>Refresh my models</button>
 <fieldset hidden>
 <label>Model name<input maxlength="60" autocomplete="off"></label>
 <button type="button" data-save-model>Save a copy to my account</button>
 <label>Saved models<select></select></label>
 <button type="button" data-open-model>Open saved model</button>
 <button type="button" data-send-print>Send saved model to Print Room</button>
 <button type="button" data-more-models hidden>Show more models</button>
 </fieldset><p role="status" aria-live="polite"></p></details>
 <div id="saveActivity" class="saveActivity" role="status" aria-live="polite" hidden><span class="activityIcon" aria-hidden="true"></span><div><strong id="saveActivityTitle"></strong><p id="saveActivityDetail"></p></div></div><details class="sceneObjects" id="sceneObjects"><summary>Objects <span id="objectCount">0</span></summary><button id="focusObject" title="Zoom to selected object">Find selected</button><label class="sceneSearch">Find an object<input id="objectSearch" type="search" placeholder="Search shapes…"></label><div id="sceneObjectList" role="group" aria-label="Objects in your scene"></div><span data-slot="objectList" hidden></span></details>
 <p class="hint">Tap an object to move or resize it. Double-tap for Duplicate and Delete. While sculpting, choose Look around first.</p><div class="workTabs" role="group" aria-label="Workshop tools"><button data-worktab="sculpt" aria-pressed="false">Sculpt</button><button data-worktab="cut" aria-pressed="false">Select & cut</button><button data-worktab="add" aria-pressed="false">Add</button></div>
 <button id="lookAround" class="lookAround" hidden aria-pressed="true">↻ Look around</button>
 <section data-workpanel="sculpt" hidden><p class="hint">Choose a brush, then draw on your sculpture. The ring shows the area you’ll change.</p><div class="brushGrid" role="group" aria-label="Sculpting brushes">
 <button data-brush="pull" aria-pressed="false"><b>↗</b>Build up<small>Pull the surface out</small></button><button data-brush="push" aria-pressed="false"><b>↘</b>Carve in<small>Push the surface in</small></button>
 <button data-brush="inflate" aria-pressed="false"><b>◉</b>Inflate<small>Expand along the surface</small></button><button data-brush="deflate" aria-pressed="false"><b>◌</b>Shrink<small>Gently tuck the surface in</small></button>
 <button data-brush="smooth" aria-pressed="false"><b>≈</b>Smooth<small>Soften lumps and bumps</small></button><button data-brush="flatten" aria-pressed="false"><b>▱</b>Flatten<small>Level a small area</small></button></div>
 <div class="brushSettings"><label>Brush radius <output id="radiusValue">6 mm</output><span data-slot="radius"></span></label><label>Strength <output id="strengthValue">Gentle</output><span data-slot="strength"></span></label></div>
 <p id="brushHelp" class="toolHelp">Look around: drag to turn; pinch or scroll to zoom.</p><p class="hint shortcuts">Desktop: hold Space to look around · hold Shift to smooth · Ctrl / ⌘ Z to undo.<br>Touch: switch to Look around to turn; two fingers pan and zoom while sculpting.</p><span data-slot="brush" hidden></span></section>
 <section data-workpanel="arrange" hidden><div class="row" id="transformTools" hidden></div><div class="row"><span data-slot="duplicate"></span><span data-slot="delete"></span></div></section>
 <section data-workpanel="cut" hidden><h3>Select a section to remove</h3><p class="hint">Select an object, then drag a box or draw around a region. Yellow polygons are selected all the way through, including the hidden back. Release, check the selection, then Delete & fill. Whole selected sections disappear.</p><div class="row"><button data-selection-kind="box" aria-pressed="true">Box select</button><button data-selection-kind="lasso" aria-pressed="false">Free select</button><button data-selection-kind="orbit" aria-pressed="false">Look around</button></div><p class="hint">Choose Cancel or press Escape to start over. Complicated boundaries may need a smaller selection. Undo restores a deleted section.</p></section>
 <section data-workpanel="add" hidden><h3>Add a shape</h3><div class="grid" id="shapeTools"></div><p class="hint">Shapes stay separate. Arrange them with the coloured handles. Your teacher checks how they join before printing.</p></section>
 <details class="moreTools"><summary>Restore, reopen & export</summary><button id="restoreApproved">Restore teacher-approved model</button><p class="hint">Start again from your teacher’s released version. Your current draft stays saved until you save again. Undo can restore your current edits.</p><p class="hint">Save to your project code, or keep an editable copy on this device.</p><div class="row"><span data-slot="downloadProject"></span><span data-slot="export"></span></div><span data-slot="projectFile"></span><span data-slot="loadProject"></span></details><span data-slot="inspect"></span>`;
 for(const [id,node] of Object.entries(nodes))panel.querySelector(`[data-slot="${id}"]`).append(node);
 panel.querySelector('#transformTools').append(...transforms);panel.querySelector('#shapeTools').append(...shapes);
 nodes.radius.min='1';nodes.radius.max='20';nodes.radius.value='6';nodes.strength.min='1';nodes.strength.max='10';nodes.strength.value='3';
 document.querySelector('.canvasPanel').append(panel.querySelector('#sceneObjects'));panel.querySelector('#submissionState').after(panel.querySelector('#restoreApproved'));
 nodes.brush.append(new Option('Shrink','deflate'));nodes.cloudSave.textContent='Save project';
 const pill=document.querySelector('.canvasHeading .pill');pill.id='toolPill';pill.textContent='LOOK AROUND';
 const hint=document.querySelector('.canvasFoot small');hint.id='navigationHint';hint.textContent='Drag to turn · pinch or scroll to zoom';
 const feedback=document.createElement('div');feedback.id='canvasFeedback';feedback.className='canvasFeedback';feedback.hidden=true;feedback.setAttribute('aria-hidden','true');document.querySelector('.canvasPanel').append(feedback);
}
