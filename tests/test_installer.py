"""Exercise the real POSIX installer using simulated downloads, never the network."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
BINARY = b'#!/bin/sh\ncase "$1" in list) exit 0 ;; doctor) echo "fixture: doctor"; exit 1 ;; esac\nexit 2\n'


class InstallerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.home = self.base / 'user with spaces'
        self.home.mkdir()
        mocks = self.base / 'mocks'
        mocks.mkdir()
        self.env = dict(os.environ, HOME=str(self.home), PATH=f'{mocks}:{os.environ["PATH"]}',
                        TEST_OS='Linux', TEST_ARCH='x86_64', TEST_ROSETTA='0', TEST_MODE='ok',
                        TEST_REQUESTS=str(self.base / 'requests'), TMPDIR=str(self.base))
        self.write_mock(mocks / 'uname', '#!/bin/sh\ncase "$1" in -s) echo "$TEST_OS" ;; -m) echo "$TEST_ARCH" ;; esac\n')
        self.write_mock(mocks / 'sysctl', '#!/bin/sh\necho "$TEST_ROSETTA"\n')
        # curl records the pinned URLs; all content comes from local fixtures.
        self.write_mock(mocks / 'curl', '''#!/usr/bin/env python3
import hashlib, json, os, pathlib, sys
args = sys.argv[1:]
url = next(x for x in args if x.startswith('https://'))
out = pathlib.Path(args[args.index('-o') + 1])
with open(os.environ['TEST_REQUESTS'], 'a') as log: log.write(url + '\\n')
mode = os.environ['TEST_MODE']
if mode == 'unreleased' or (mode == 'missing-asset' and not url.endswith('/latest')): sys.exit(22)
binary = %r
if mode == 'unrunnable': binary = b'#!/bin/sh\\nexit 126\\n'
if url.endswith('/latest'):
    out.write_text(json.dumps({'tag_name': 'v0.1.0' if mode != 'bad-tag' else '../../malicious'}))
elif url.endswith('/checksums.txt'):
    arch = 'arm64' if os.environ['TEST_ARCH'] in ('arm64', 'aarch64') or os.environ['TEST_ROSETTA'] == '1' else 'amd64'
    system = 'darwin' if os.environ['TEST_OS'] == 'Darwin' else 'linux'
    name = 'agent-boot-' + system + '-' + arch
    digest = hashlib.sha256(binary).hexdigest() if mode != 'corrupt' else '0' * 64
    if mode == 'missing-checksum': name = 'some-other-file'
    line = digest + '  ' + name + '\\n'
    out.write_text(line * (2 if mode == 'duplicate-checksum' else 1))
else: out.write_bytes(binary)
''' % BINARY)

    @staticmethod
    def write_mock(path, content):
        path.write_text(content)
        path.chmod(0o755)

    def run_install(self, **overrides):
        return subprocess.run(['sh', str(ROOT / 'install.sh')], env=dict(self.env, **overrides),
                              capture_output=True, text=True, timeout=10)

    @property
    def installed(self):
        return self.home / '.local/bin/agent-boot'

    def assert_no_temp_files(self):
        self.assertFalse(list((self.home / '.local/bin').glob('.agent-boot.*')))
        # mktemp working directories have no suffix, fixture folders have explicit names.
        self.assertFalse([p for p in self.base.glob('tmp.*') if p.is_dir()])

    def test_supported_operating_systems_architectures_and_spaces(self):
        for system, machine, rosetta, target in [
            ('Linux', 'x86_64', '0', 'linux-amd64'),
            ('Linux', 'aarch64', '0', 'linux-arm64'),
            ('Darwin', 'x86_64', '0', 'darwin-amd64'),
            ('Darwin', 'arm64', '1', 'darwin-arm64'),
            ('Darwin', 'x86_64', '1', 'darwin-arm64'),
        ]:
            with self.subTest(target=target, machine=machine):
                result = self.run_install(TEST_OS=system, TEST_ARCH=machine, TEST_ROSETTA=rosetta)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.installed.read_bytes(), BINARY)
                self.assertTrue(os.access(self.installed, os.X_OK))
                self.assertIn(f'/releases/download/v0.1.0/agent-boot-{target}', (self.base / 'requests').read_text())
                self.assertIn('fixture: doctor', result.stdout)
                # doctor reporting missing tools is not an installer failure.
                self.assertIn('环境检查发现缺失项', result.stdout)
                self.assert_no_temp_files()

    def test_reject_bad_or_missing_releases_before_replacing_an_existing_installation(self):
        self.installed.parent.mkdir(parents=True)
        self.installed.write_text('existing installation')
        for mode in ['unreleased', 'missing-asset', 'bad-tag', 'corrupt', 'missing-checksum', 'duplicate-checksum', 'unrunnable']:
            with self.subTest(mode=mode):
                result = self.run_install(TEST_MODE=mode)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(self.installed.read_text(), 'existing installation')
                self.assertNotIn('已安装', result.stdout)
                self.assertNotIn('fixture: doctor', result.stdout)
                self.assert_no_temp_files()

    def test_fail_unsupported_architecture_without_downloading(self):
        result = self.run_install(TEST_ARCH='riscv64')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('当前架构暂不支持', result.stderr)
        self.assertFalse((self.base / 'requests').exists())
        self.assertFalse(self.installed.exists())


if __name__ == '__main__':
    unittest.main()
