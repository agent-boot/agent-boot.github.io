import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCommand, detectPlatform, availablePlatforms, platforms } from '../assets/app.js';

test('detect desktop platforms without mistaking phones or iPads for a Mac', () => {
  assert.equal(detectPlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }), 'windows');
  assert.equal(detectPlatform({ platform: 'MacIntel' }), 'macos');
  assert.equal(detectPlatform({ userAgentData: { platform: 'Linux' } }), 'linux');
  assert.equal(detectPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' }), null);
  assert.equal(detectPlatform({ platform: 'MacIntel', maxTouchPoints: 5 }), null);
  assert.equal(detectPlatform({ userAgent: 'iPhone' }), null);
  assert.equal(detectPlatform({}), null);
});

test('generate usable platform commands and restrict selection to supported tools', () => {
  assert.equal(buildCommand('windows', ['codex', 'git'], true), 'agent-boot install codex git --dry-run');
  assert.equal(buildCommand('windows', ['git', 'codex'], false), 'agent-boot install codex git');
  assert.equal(buildCommand('macos', ['codex'], false), '"$HOME/.local/bin/agent-boot" install codex');
  assert.equal(buildCommand('linux', ['git'], true), '"$HOME/.local/bin/agent-boot" install git --dry-run');
  assert.equal(buildCommand('linux', [], true), '"$HOME/.local/bin/agent-boot" list');
  assert.equal(buildCommand('windows', ['git; whoami'], false), 'agent-boot list');
  assert.ok(platforms.windows.bootstrap.includes('https://agent-boot.github.io/install.ps1'));
  assert.ok(platforms.linux.bootstrap.includes('https://agent-boot.github.io/install.sh'));
});

test('a release is ready only when a matching raw binary and checksum manifest exist', () => {
  const release = names => ({ tag_name: 'v0.1.0', assets: names.map(name => ({ name })) });
  assert.deepEqual(availablePlatforms(null), []);
  assert.deepEqual(availablePlatforms(release(['SHA256SUMS'])), []);
  assert.deepEqual(availablePlatforms(release(['agent-boot-windows-amd64.exe'])), []);
  assert.deepEqual(availablePlatforms(release(['SHA256SUMS', 'agent-boot-linux-amd64.tar.gz'])), []);
  const complete = release(['SHA256SUMS', 'agent-boot-windows-amd64.exe', 'agent-boot-darwin-arm64', 'agent-boot-linux-amd64']);
  assert.deepEqual(availablePlatforms(complete), ['windows', 'macos', 'linux']);
  assert.deepEqual(availablePlatforms({ ...complete, prerelease: true }), []);
  assert.deepEqual(availablePlatforms({ ...complete, draft: true }), []);
});

test('recognize the seven assets actually published in v0.1.0', () => {
  const assets = [
    'agent-boot-darwin-amd64', 'agent-boot-darwin-arm64',
    'agent-boot-linux-amd64', 'agent-boot-linux-arm64',
    'agent-boot-windows-amd64.exe', 'agent-boot-windows-arm64.exe', 'SHA256SUMS',
  ].map(name => ({ name }));
  assert.deepEqual(availablePlatforms({ tag_name: 'v0.1.0', assets }), ['windows', 'macos', 'linux']);
  assert.deepEqual(availablePlatforms({ tag_name: 'v0.1.0', assets: assets.filter(asset => asset.name !== 'SHA256SUMS') }), []);
});
