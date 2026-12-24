// Run with node --test frontend/engine.test.js (Node 18+).
const test = require('node:test');
const assert = require('node:assert/strict');
const {judge, mentions, swap, demo, examples, ask, yaml} = require('./engine.js');

test('local examples distinguish the reader from the memory bot', () => {
  for (const name of ['deadline', 'fee', 'language']) {
    const c = examples[name];
    for (const target of ['reader', 'memory']) {
      const answer = text => demo(target, c.question, text);
      const verdict = judge(answer(c.context), answer(swap(c)), c.before || c.from, c.after || c.to);
      assert.equal(verdict, target === 'reader' ? 'PASS' : 'IGNORED');
    }
  }
});

test('literal replacements, escaped punctuation and word boundaries', () => {
  assert.equal(swap({context:'1.5 1.5', from:'1.5', to:'$&'}), '$& $&');
  assert.ok(mentions('I prefer c++.', 'C++'));
  assert.ok(!mentions('15 March', '5 March'));
  assert.ok(!mentions('café', 'caf'));
  assert.ok(!mentions('March_25', 'March'));
});

test('baseline failure takes priority and both values are ambiguous', () => {
  assert.equal(judge('x', 'new', 'old', 'new'), 'BASELINE_FAIL');
  assert.equal(judge('old', 'new and OLD', 'old', 'new'), 'UNCLEAR');
  assert.equal(judge('old', 'other', 'old', 'new'), 'WRONG');
});

test('export quotes values and preserves expected answers independently', () => {
  const data = yaml({...examples.fee, name:'fee', question:'cost: "how much?"', target:'reader'});
  assert.ok(data.includes('question: ' + JSON.stringify('cost: "how much?"')));
  assert.ok(data.includes('expect: {before: "500", after: "750"}'));
  assert.ok(data.includes('function: toy_bots:reads_context'));
});

test('HTTP sends only question and context, checks response, and supports abort', async t => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  const config = {...examples.deadline, target:'http', url:'https://example.test/ask', field:'text'};
  const contexts = [];
  global.fetch = async (url, request) => {
    assert.equal(url, config.url);
    assert.equal(request.method, 'POST');
    assert.equal(request.credentials, 'omit');
    const body = JSON.parse(request.body);
    assert.deepEqual(Object.keys(body).sort(), ['context','question']);
    assert.equal(body.question, config.question);
    contexts.push(body.context);
    request.signal?.throwIfAborted();
    return Response.json({text:'15 March'});
  };
  assert.equal(await ask(config, config.context), '15 March');
  await ask(config, swap(config));
  assert.deepEqual(contexts, [config.context, swap(config)]);
  await assert.rejects(ask(config, config.context, AbortSignal.abort()), {name:'AbortError'});
  await assert.rejects(ask({...config, field:'missing'}, config.context), /missing/);
  global.fetch = async () => new Response('', {status:500});
  await assert.rejects(ask(config, config.context), /500/);
});

test('look-alike spaces and hyphens still match', () => {
  assert.ok(mentions('Due 24\u202fMay.', '24 May'));
  assert.ok(mentions('Ada\u00a0Lovelace', 'Ada Lovelace'));
  assert.ok(mentions('Falcon\u20112', 'Falcon-2'));
});
