'use strict';
const byId = id => document.getElementById(id);
const form = byId('playground');
const modal = byId('modal');
const editorFields = ['question', 'context', 'from', 'to', 'before', 'after'];
const historyItems = [];
const explanations = {
  PASS: 'The answer followed the changed fact.',
  IGNORED: 'The second answer still uses the old value.',
  WRONG: 'The second answer contains neither expected value.',
  UNCLEAR: 'The second answer mentions both values. Check it manually.',
  BASELINE_FAIL: 'The first answer missed the original value, so this swap is inconclusive.'
};
let result = null;
let controller = null;
let showingAnswers = false;
let modified = false;

// Each frame is an independent render of the same mechanical assembly.
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
let paused = motionQuery.matches;
let idleTimer, animation, highlightTimer;
let nextKey = -1;
const frames = new Map();
function preload() {
  for (let step = -4; step <= 4; step++) {
    if (frames.has(step)) continue;
    const image = new Image();
    image.src = 'assets/key' + step + '.webp';
    frames.set(step, image);
  }
}
function press(direction, highlight = true) {
  if (highlight) {
    clearTimeout(highlightTimer);
    const current = byId(direction < 0 ? 'original' : 'swapped');
    const other = byId(direction > 0 ? 'original' : 'swapped');
    other.classList.remove('lit');
    current.classList.add('lit');
    highlightTimer = setTimeout(() => current.classList.remove('lit'), 1200);
  }
  if (paused) return;
  preload();
  cancelAnimationFrame(animation);
  const start = performance.now();
  const travel = [1, 2, 3, 4, 4, 4, 4, 4, 3, 2, 1, 0];
  function step(time) {
    const index = Math.max(0, Math.floor((time - start) / 24));
    const frame = frames.get((travel[index] || 0) * direction);
    if (frame.complete && frame.naturalWidth) byId('keyboard').src = frame.src;
    if (index < travel.length) animation = requestAnimationFrame(step);
  }
  animation = requestAnimationFrame(step);
}
function idle(delay = 2700) {
  clearTimeout(idleTimer);
  if (paused || document.hidden || controller) return;
  idleTimer = setTimeout(() => {
    if (byId('keyboard').getBoundingClientRect().bottom > 0 && !modal.open) {
      press(nextKey, false);
      nextKey *= -1;
    }
    idle();
  }, delay);
}
function setMotion(off) {
  paused = off;
  cancelAnimationFrame(animation);
  byId('keyboard').src = 'assets/key0.webp';
  byId('motion').setAttribute('aria-label', off ? 'Play animation' : 'Pause animation');
  byId('motion').querySelector('use').setAttribute('href', off ? '#play' : '#pause');
  if (!off) preload();
  idle(1300);
}
document.querySelectorAll('.hit').forEach(button => {
  button.onclick = () => {
    press(Number(button.dataset.key));
    idle();
  };
});
byId('motion').onclick = () => setMotion(!paused);
motionQuery.onchange = event => setMotion(event.matches);
document.addEventListener('visibilitychange', () => idle());
setMotion(paused);

function readCase() {
  const values = Object.fromEntries(editorFields.map(key => [key, byId(key).value]));
  values.before = values.before.trim() || values.from;
  values.after = values.after.trim() || values.to;
  values.target = byId('target').value;
  values.name = modified ? 'custom' : byId('example').value;
  if (values.target === 'http') {
    values.url = byId('url').value;
    values.field = byId('field').value.trim();
  }
  return values;
}

function writeCase(data) {
  for (const key of editorFields) byId(key).value = data[key] || '';
  byId('url').setCustomValidity('');
  byId('field').setCustomValidity('');
  byId('expected').open = !!(data.before || data.after);
  modified = false;
  preview();
}

function status(text, state = '') {
  byId('status').textContent = text;
  byId('status').dataset.state = state;
}

function highlight(id, text, token, isNew) {
  const node = byId(id);
  node.replaceChildren();
  if (!token || !text.includes(token)) {
    node.textContent = text || '—';
    return;
  }
  const parts = text.split(token);
  parts.forEach((part, index) => {
    if (index) {
      const mark = document.createElement('mark');
      if (isNew) mark.className = 'new';
      mark.textContent = token;
      node.append(mark);
    }
    node.append(part);
  });
}

function display(test) {
  const answers = showingAnswers && result;
  byId('viewTitle').textContent = answers ? 'Test results' : 'Live preview';
  document.querySelectorAll('.kind').forEach(node => node.textContent = answers ? 'Answer' : '');
  highlight('originalText', answers ? result.first : test.context, answers ? test.before : test.from, false);
  highlight('swappedText', answers ? result.second : SwapTest.swap(test), answers ? test.after : test.to, true);
  byId('switchView').hidden = !result || result.verdict === 'ERROR';
  byId('switchView').textContent = answers ? 'View contexts' : 'View answers';
}

function preview() {
  if (controller) return;
  result = null;
  showingAnswers = false;
  const test = readCase();
  const http = test.target === 'http';
  byId('connection').hidden = !http;
  byId('url').disabled = byId('field').disabled = !http;
  byId('url').required = http;
  byId('notice').textContent = http ? 'Requests go directly to your endpoint' : 'Demo runs locally in your browser';
  byId('before').placeholder = test.from;
  byId('after').placeholder = test.to;
  const message = !test.from.trim() || !test.to.trim() ? 'Enter both swap values.'
    : !test.context.includes(test.from) ? '“Swap from” must match text in the context exactly.'
    : test.from.toLowerCase() === test.to.toLowerCase() ? 'Choose a different replacement value.'
    : !test.question.trim() ? 'Enter a question.' : '';
  byId('from').setCustomValidity(message);
  byId('reverse').disabled = !!message;
  byId('explanation').textContent = message;
  status(message ? 'Editing' : 'Ready');
  display(test);
}

function validate() {
  const test = readCase();
  if (test.target === 'http') {
    let valid = false;
    try {
      const url = new URL(test.url);
      valid = ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
    } catch {}
    byId('url').setCustomValidity(valid ? '' : 'Enter an HTTP or HTTPS URL without login details.');
    byId('field').setCustomValidity(test.field ? '' : 'Enter the response field.');
  }
  return form.reportValidity();
}
byId('example').onchange = () => writeCase(SwapTest.examples[byId('example').value]);
byId('restore').onclick = () => byId('example').onchange();
form.oninput = event => {
  const id = event.target.id;
  if (id === 'example') return;
  if (editorFields.includes(id)) modified = true;
  if (id === 'url' || id === 'field') event.target.setCustomValidity('');
  preview();
};
byId('reverse').onclick = () => {
  const test = readCase();
  byId('context').value = SwapTest.swap(test);
  [byId('from').value, byId('to').value] = [test.to, test.from];
  [byId('before').value, byId('after').value] = [byId('after').value, byId('before').value];
  modified = true;
  preview();
};
byId('switchView').onclick = () => {
  showingAnswers = !showingAnswers;
  display(readCase());
};

function showResult(test, data) {
  result = data;
  showingAnswers = data.verdict !== 'ERROR';
  display(test);
  status(data.verdict, data.verdict === 'PASS' ? 'good' : 'warn');
  byId('explanation').textContent = data.error || explanations[data.verdict];
}
function busy(active) {
  for (const id of ['fields', 'target', 'restore', 'yaml', 'history']) byId(id).disabled = active;
  byId('run').querySelector('span').textContent = active ? 'Cancel' : 'Run test';
  byId('run').querySelector('use').setAttribute('href', active ? '#close' : '#play');
  byId('output').setAttribute('aria-busy', String(active));
}
form.onsubmit = async event => {
  event.preventDefault();
  if (controller) {
    controller.abort();
    return;
  }
  if (!validate()) return;
  const test = readCase();
  preview();
  clearTimeout(idleTimer);
  busy(true);
  controller = new AbortController();
  const {signal} = controller;
  const timeout = setTimeout(() => controller?.abort('timeout'), 60000);
  const ask = async direction => {
    signal.throwIfAborted();
    status(direction < 0 ? 'Testing A' : 'Testing B');
    press(direction);
    const context = direction < 0 ? test.context : SwapTest.swap(test);
    const [answer] = await Promise.all([
      SwapTest.ask(test, context, signal),
      new Promise(resolve => setTimeout(resolve, paused ? 0 : 345))
    ]);
    signal.throwIfAborted();
    return answer;
  };
  let data;
  try {
    const first = await ask(-1);
    const second = await ask(1);
    data = {first, second, verdict: SwapTest.judge(first, second, test.before, test.after)};
  } catch (error) {
    if (!signal.aborted || signal.reason === 'timeout') {
      const message = signal.reason === 'timeout' ? 'The test timed out after 60 seconds.'
        : error instanceof TypeError ? 'Cannot reach this endpoint. Check its URL, HTTPS and CORS settings.'
        : error instanceof SyntaxError ? 'The endpoint did not return valid JSON.' : error.message;
      data = {verdict: 'ERROR', error: message};
    }
  } finally {
    clearTimeout(timeout);
    controller = null;
    busy(false);
    idle();
  }
  if (!data) return preview();
  showResult(test, data);
  historyItems.unshift({test, data});
  historyItems.length = Math.min(historyItems.length, 20);
  byId('count').hidden = false;
  byId('count').textContent = historyItems.length;
  const rect = byId('output').getBoundingClientRect();
  if (rect.bottom > innerHeight || rect.top < 0) byId('output').scrollIntoView({block: 'nearest'});
};

function openDialog(title, template) {
  byId('dialogTitle').textContent = title;
  const body = byId('body');
  body.replaceChildren();
  if (template) body.append(byId(template).content.cloneNode(true));
  modal.showModal();
  return body;
}
byId('dismiss').onclick = () => modal.close();
byId('guide').onclick = () => openDialog('How it works', 'help');
byId('history').onclick = () => {
  const body = openDialog('Run history');
  body.textContent = historyItems.length ? 'Select a run to restore it. This tab keeps up to 20 runs until you reload.'
    : 'No runs yet. Run a test to compare answers here.';
  for (const {test, data} of historyItems) {
    const row = document.createElement('button');
    row.className = 'entry';
    const label = document.createElement('small');
    label.textContent = data.verdict + ' · ' + test.target + ' · ' + test.from + ' → ' + test.to;
    row.append(test.question, label);
    row.onclick = () => {
      modal.close();
      byId('target').value = test.target;
      byId('example').value = test.name;
      byId('url').value = test.url || '';
      byId('field').value = test.field || 'answer';
      writeCase({...test, before: test.before === test.from ? '' : test.before, after: test.after === test.to ? '' : test.after});
      showResult(test, data);
      byId('output').scrollIntoView({block: 'nearest'});
    };
    body.append(row);
  }
};

byId('yaml').onclick = () => {
  if (!validate()) return;
  const test = readCase();
  const yaml = SwapTest.yaml(test);
  const body = openDialog('Export YAML', 'export');
  byId('instructions').textContent = test.target === 'http'
    ? 'Save the file and run “swaptest case.yaml” with the CLI.'
    : 'Save case.yaml in the repository’s examples folder beside toy_bots.py. Then run “swaptest examples/case.yaml”.';
  body.querySelector('pre').textContent = yaml;
  const url = URL.createObjectURL(new Blob([yaml], {type:'application/yaml'}));
  body.querySelector('a').href = url;
  modal.addEventListener('close', () => URL.revokeObjectURL(url), {once:true});
  byId('copyYaml').onclick = async event => {
    const button = event.currentTarget;
    try {
      await navigator.clipboard.writeText(yaml);
      button.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(body.querySelector('pre'));
      button.textContent = 'Text selected';
    }
  };
};
byId('example').onchange();
