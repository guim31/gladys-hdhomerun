// -----------------------------------------------------------------------------
// Serve one fake HDHomeRun box over real HTTP (port 80), for the Docker check
// of the README: `node scripts/serve-fake-box.js atsc|dvb`. Not used by the tests.
// -----------------------------------------------------------------------------

import { createServer } from 'node:http';
import { FakeBox } from '../test/helpers/fakeHdhomerun.js';

const model = process.argv[2] ?? 'atsc';
const host = process.env.FAKE_HOST ?? '192.0.2.20';
const box = new FakeBox(model, host);

createServer((req, res) => {
  const { status, body } = box.answer(req.method, req.url);
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(body);
}).listen(Number(process.env.PORT ?? 80), () => {
  console.log(`Fake HDHomeRun ${box.deviceId} (${model}) listening`);
});
