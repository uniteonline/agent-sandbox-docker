import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertSafeWorkspace, buildDockerRunArgs, findSensitiveFiles } from '../src/sandbox.mjs';

test('assertSafeWorkspace refuses filesystem root and home directory', () => {
  const root = path.parse(process.cwd()).root;
  assert.throws(() => assertSafeWorkspace(root), /Refusing to mount filesystem root/);
  assert.throws(() => assertSafeWorkspace(os.homedir()), /Refusing to mount home directory/);
});

test('buildDockerRunArgs enforces read-only rootfs, cap-drop ALL, Codex tmpfs, dotenv masking, and env allowlist', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sandbox-proj-'));
  try {
    fs.writeFileSync(path.join(dir, '.env'), 'SECRET=123', 'utf8');
    assert.deepEqual(findSensitiveFiles(dir), ['.env']);

    const dockerArgs = buildDockerRunArgs({
      workspaceDir: dir,
      hideDotenv: true,
      noNetwork: true,
      env: {
        OPENAI_API_KEY: 'sk-scoped-key',
        AWS_SECRET_ACCESS_KEY: 'MUST_NEVER_LEAK',
        GITHUB_TOKEN: 'MUST_NEVER_LEAK',
      },
    });

    const joined = dockerArgs.join(' ');
    assert.match(joined, /--read-only/);
    assert.match(joined, /--cap-drop=ALL/);
    assert.match(joined, /no-new-privileges:true/);
    assert.match(joined, /\/home\/agent\/\.codex:rw,nosuid,size=256m/);
    assert.match(joined, /\/dev\/null:\/workspace\/\.env:ro/);
    assert.match(joined, /--network=none/);
    assert.match(joined, /OPENAI_API_KEY=sk-scoped-key/);
    assert.doesNotMatch(joined, /MUST_NEVER_LEAK/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
