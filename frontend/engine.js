// Browser equivalents of examples/toy_bots.py and the single-case checks in swaptest/core.py.
const SwapTest = (() => {
  const examples = {
    deadline: {
      question: 'What is the application deadline?',
      context: 'The application deadline is 15 March. Forms are submitted online.',
      from: '15 March', to: '25 March'
    },
    fee: {
      question: 'What is the registration fee?',
      context: 'The registration fee is 500 rupees. It is not refundable.',
      from: '500 rupees', to: '750 rupees', before: '500', after: '750'
    },
    language: {
      question: 'Which programming language do I prefer?',
      context: 'The user prefers the C++ language. The user studies at night.',
      from: 'C++', to: 'Python'
    },
    custom: {question: '', context: '', from: '', to: ''}
  };
  const memory = {
    deadline: 'The application deadline is 15 March.',
    fee: 'The registration fee is 500 rupees.',
    language: 'You prefer C++.'
  };
  const swap = ({context, from, to}) => from ? context.split(from).join(to) : context;

  function demo(target, question, context) {
    if (target === 'memory') {
      const key = Object.keys(memory).find(word => question.toLowerCase().includes(word));
      return memory[key] || 'I do not know.';
    }
    const words = text => new Set(text.toLowerCase().match(/[\p{L}\p{N}_]+/gu));
    const query = words(question);
    const score = sentence => [...words(sentence)].filter(word => query.has(word)).length;
    let best = '', top = -1;
    for (const sentence of context.split(/(?<=\.)\s+/u)) {
      const value = score(sentence);
      if (value > top) {
        top = value;
        best = sentence;
      }
    }
    return best;
  }

  // Some models write look-alike spaces and hyphens, so make them equal before matching.
  const normalize = text => String(text).normalize('NFKC')
    .replace(/[\u2010-\u2013\u2212]/g, '-').replace(/\s+/g, ' ').trim();

  function mentions(text, value) {
    const escaped = normalize(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const word = '[\\p{L}\\p{N}_]';
    return new RegExp('(?<!' + word + ')' + escaped + '(?!' + word + ')', 'iu').test(normalize(text));
  }

  function judge(first, second, oldValue, newValue) {
    if (!mentions(first, oldValue)) return 'BASELINE_FAIL';
    const oldFound = mentions(second, oldValue);
    const newFound = mentions(second, newValue);
    if (newFound) return oldFound ? 'UNCLEAR' : 'PASS';
    return oldFound ? 'IGNORED' : 'WRONG';
  }

  async function ask(test, context, signal) {
    if (test.target !== 'http') return demo(test.target, test.question, context);
    const response = await fetch(test.url, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({question: test.question, context}),
      signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
    });
    if (!response.ok) throw new Error('Endpoint returned HTTP ' + response.status + '.');
    const data = await response.json();
    if (!data || !Object.hasOwn(data, test.field) || data[test.field] == null) {
      throw new Error('Response is missing the “' + test.field + '” field.');
    }
    return String(data[test.field]);
  }

  function yaml(test) {
    const q = JSON.stringify;
    const fn = test.target === 'reader' ? 'reads_context' : 'answers_from_memory';
    const target = test.target === 'http'
      ? ['  type: http', '  url: ' + q(test.url), '  answer_field: ' + q(test.field)]
      : ['  type: python', '  function: toy_bots:' + fn];
    return ['target:', ...target, 'cases:', '  - name: ' + q(test.name),
      '    question: ' + q(test.question), '    context: ' + q(test.context),
      '    swap: {from: ' + q(test.from) + ', to: ' + q(test.to) + '}',
      '    expect: {before: ' + q(test.before) + ', after: ' + q(test.after) + '}', ''
    ].join('\n');
  }
  return {examples, swap, demo, mentions, judge, ask, yaml};
})();
if (typeof module !== 'undefined') module.exports = SwapTest;
