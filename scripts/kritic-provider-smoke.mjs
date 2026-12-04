// A live check consumes one ordinary operator request through the same accounting as a student.
const token = process.env.KRITIC_SMOKE_STUDENT_TOKEN;
if (!token) throw new Error('Supply an authenticated operator session for this opt-in check.');
const start = Date.now();
const response = await fetch('https://www.kampusbw.site/api/kritic-audit', {
  method: 'POST', redirect: 'error',
  headers: {authorization: 'Bearer ' + token, 'content-type': 'application/json'},
  body: JSON.stringify({promptText: 'Help me pass MAT111. Give me one factorisation exercise.'}),
});
if (!response.ok) throw new Error('Kritic returned HTTP ' + response.status);
const {reply} = await response.json();
if (typeof reply !== 'string' || !/factor|quadratic/i.test(reply) || !/[=²^]/.test(reply))
  throw new Error('Expected a concrete algebra exercise.');
console.log('Received an algebra exercise through the student route in', Date.now() - start, 'ms.');
