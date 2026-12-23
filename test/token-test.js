const { assert } = require('./assert');

let settings = {};
let workspaceSettings = {};
let updateError = null;
const secrets = new Map();
const info = [];
const errors = [];
const warnings = [];
const inputs = [];
const answers = {};

const vscodeStub = {
  ConfigurationTarget: { Global: 1 },
  window: {
    showInformationMessage: (message) => { info.push(message); },
    showErrorMessage: async (message) => { errors.push(message); return answers.error; },
    showWarningMessage: (message) => { warnings.push(message); },
    showInputBox: async (options) => { inputs.push(options); return answers.input; }
  },
  workspace: {
    getConfiguration: () => ({
      get: (key) => Object.assign({ email: 'a@b.com' }, settings, workspaceSettings)[key],
      inspect: (key) => ({ globalValue: settings[key], workspaceValue: workspaceSettings[key] }),
      update: async (key, value, target) => {
        if (updateError) throw updateError;
        assert(target === 1 && value === undefined, 'only user settings are cleared');
        delete settings[key];
      }
    })
  }
};

const Module = require('module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return request === 'vscode' ? 'vscode' : resolve.call(this, request, ...rest);
};
require.cache.vscode = { id: 'vscode', filename: 'vscode', loaded: true, exports: vscodeStub, children: [], paths: [] };

const { initCredentials, setTokenCommand, credentialsFor } = require('../src/editor/credentials');
const { parsePageUrl } = require('../src/core/confluenceClient');

const SECRET = 'confluenceToMd.token';
const { site } = parsePageUrl('https://acme.atlassian.net/wiki/spaces/DEMO/pages/123/Page');
const context = {
  secrets: {
    get: async (key) => secrets.get(key),
    store: async (key, value) => { secrets.set(key, value); },
    delete: async (key) => { secrets.delete(key); }
  }
};

function reset() {
  settings = {};
  workspaceSettings = {};
  updateError = null;
  secrets.clear();
  secrets.set(SECRET, 'T');
  for (const list of [info, errors, warnings, inputs]) list.length = 0;
  answers.error = undefined;
  answers.input = undefined;
}

async function main() {
  reset();
  settings.token = ' OLD ';
  const [, moved] = await Promise.all([initCredentials(context), credentialsFor(site)]);
  assert(secrets.get(SECRET) === 'OLD' && !('token' in settings), 'a token in the user settings moves to secure storage');
  assert(info.length === 1 && info[0].includes('moved'), 'the move is reported once, got: ' + info.join(' | '));
  assert(moved.token === 'OLD' && moved.email === 'a@b.com', 'the moved token is used');
  assert(!info.concat(errors, warnings).some((m) => m.includes('OLD')), 'messages never show the token');

  reset();
  settings.token = 'OLD';
  updateError = new Error('settings.json is read-only');
  assert((await credentialsFor(site)).token === 'OLD', 'the token still works when the move fails');
  assert(warnings.length === 1 && warnings[0].includes('read-only') && settings.token === 'OLD', 'and the failure is reported');

  reset();
  workspaceSettings.token = 'WS';
  assert((await credentialsFor(site)).token === 'WS', 'a workspace token wins over the stored one');
  assert(secrets.get(SECRET) === 'T' && workspaceSettings.token === 'WS', 'and is not moved');

  reset();
  secrets.clear();
  assert(await credentialsFor(site) === null && errors.length === 1 && !inputs.length, 'no credentials without a token');

  reset();
  secrets.clear();
  answers.error = 'Set Token';
  answers.input = ' NEW ';
  assert((await credentialsFor(site)).token === 'NEW' && secrets.get(SECRET) === 'NEW', 'a token typed on demand is stored and used');
  assert(inputs[0].password === true, 'the token is typed into a password field');

  reset();
  await setTokenCommand();
  assert(secrets.get(SECRET) === 'T' && !info.length, 'cancelling keeps the stored token');
  answers.input = '';
  await setTokenCommand();
  assert(!secrets.has(SECRET), 'an empty field removes the stored token');

  console.log('PASS: token storage ok');
}

main().catch((e) => { console.error(e); process.exit(1); });
