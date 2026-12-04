export const SITE = 'https://agent-boot.github.io';
export const RELEASES = 'https://api.github.com/repos/agent-boot/agent-boot/releases/latest';

export const platforms = {
  windows: {
    name: 'Windows', badge: 'WINDOWS', shell: 'PowerShell', script: 'install.ps1',
    bootstrap: `irm ${SITE}/install.ps1 | iex`,
    binary: 'agent-boot',
    description: '打开 PowerShell，粘贴下面的命令。脚本会识别系统架构，下载、校验并运行环境检查。',
    detail: '安装到当前用户目录，并更新当前终端和用户 PATH。无需预装 Git、Node.js 或 Go。',
  },
  macos: {
    name: 'macOS', badge: 'MACOS', shell: '终端 · zsh / bash', script: 'install.sh',
    bootstrap: `curl -fsSL ${SITE}/install.sh | sh`,
    binary: '"$HOME/.local/bin/agent-boot"',
    description: '打开「终端」，粘贴下面的命令。脚本会识别 Apple Silicon / Intel，下载、校验并运行环境检查。',
    detail: '安装到 ~/.local/bin；下方命令使用完整路径，当前终端即可运行。无需预装 Homebrew、Node.js 或 Go。',
  },
  linux: {
    name: 'Linux', badge: 'LINUX', shell: '终端 · sh / bash', script: 'install.sh',
    bootstrap: `curl -fsSL ${SITE}/install.sh | sh`,
    binary: '"$HOME/.local/bin/agent-boot"',
    description: '在 Ubuntu / Debian 打开终端，粘贴下面的命令。脚本会识别 x64 / ARM64，下载、校验并运行环境检查。需要 curl 和 SHA-256 校验工具。',
    detail: '安装到 ~/.local/bin，无需 sudo。CLI 首版仅支持 Ubuntu / Debian；安装系统工具时可能需要 sudo。',
  },
};

export function detectPlatform(nav = {}) {
  const value = `${nav.userAgentData?.platform || ''} ${nav.platform || ''} ${nav.userAgent || ''}`;
  if (/Android|iPhone|iPad|iPod/i.test(value) || (/Mac/i.test(value) && nav.maxTouchPoints > 1)) return null;
  if (/Windows|Win32|Win64/i.test(value)) return 'windows';
  if (/Macintosh|MacIntel|Mac OS/i.test(value)) return 'macos';
  if (/Linux|X11/i.test(value)) return 'linux';
  return null;
}

export function buildCommand(os, tools, dryRun) {
  const chosen = ['codex', 'git'].filter(tool => tools.includes(tool));
  if (!chosen.length) return `${platforms[os].binary} list`;
  return `${platforms[os].binary} install ${chosen.join(' ')}${dryRun ? ' --dry-run' : ''}`;
}

// Match only the raw binary contract shared with the CLI release workflow.
export function availablePlatforms(release) {
  if (!release || release.draft || release.prerelease || !release.tag_name) return [];
  const names = new Set((release.assets || []).map(asset => asset.name));
  if (!names.has('SHA256SUMS')) return [];
  return Object.keys(platforms).filter(os => {
    const target = os === 'macos' ? 'darwin' : os;
    return ['amd64', 'arm64'].some(arch => names.has(`agent-boot-${target}-${arch}${os === 'windows' ? '.exe' : ''}`));
  });
}

export function init(doc = document, nav = navigator) {
  const get = id => doc.getElementById(id);
  let current = detectPlatform(nav) || 'windows';
  let releaseState = null;
  let copyTimer;
  const tabs = [...doc.querySelectorAll('[data-os]')];

  function showRelease() {
    const status = get('release-status');
    const description = get('release-description');
    get('release-indicator').classList.remove('ready');
    if (!releaseState) return;
    if (releaseState.kind === 'missing') {
      status.textContent = '首个正式版本准备中';
      description.textContent = '当前安装命令尚不可用。发布对应平台的二进制与校验文件后即可使用。';
    } else if (releaseState.kind === 'error') {
      status.textContent = '查看最新发布状态 ↗';
      description.textContent = '暂时无法检查。安装需要对应平台的发布包与 SHA-256 校验文件。';
    } else {
      const ready = availablePlatforms(releaseState.release);
      status.textContent = `${releaseState.release.tag_name} · ${ready.includes(current) ? '可下载安装' : '当前平台暂缺发布包'}`;
      description.textContent = ready.includes(current) ? '脚本自动识别架构；以对应架构的发布文件为准。' : '请查看 Releases，确认所需平台的二进制和 SHA256SUMS。';
      get('release-indicator').classList.toggle('ready', ready.includes(current));
    }
  }

  function updateCommand() {
    const selected = [...doc.querySelectorAll('input[name="tool"]:checked')].map(input => input.value);
    const dryRun = get('dry-run').checked;
    get('tool-command').textContent = buildCommand(current, selected, dryRun);
    get('plan-explanation').textContent = dryRun ? '只预览，不安装' : '执行安装';
    const names = ['codex', 'git'].filter(tool => selected.includes(tool)).map(tool => tool === 'codex' ? 'Codex' : 'Git');
    get('command-help').textContent = !selected.length ? '还没有选择工具。先查看当前平台支持的工具列表。' : dryRun ? '预览安装来源和前置条件。确认后关闭预览开关，复制新的安装命令。' : `按顺序安装 ${names.join('、')}，跳过已有工具，并在安装后检查。`;
    get('list-command').textContent = `${platforms[current].binary} list`;
    get('doctor-command').textContent = `${platforms[current].binary} doctor`;
  }

  function select(os, focus = false) {
    current = os;
    const platform = platforms[os];
    for (const tab of tabs) {
      const active = tab.dataset.os === os;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    }
    get('platform-panel').setAttribute('aria-labelledby', `tab-${os}`);
    get('platform-badge').textContent = platform.badge;
    get('shell-label').textContent = platform.shell;
    get('platform-description').textContent = platform.description;
    get('install-detail').textContent = platform.detail;
    get('bootstrap-command').textContent = platform.bootstrap;
    get('script-link').setAttribute('href', platform.script);
    get('script-link').textContent = `${platform.script} ↗`;
    updateCommand();
    showRelease();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab.dataset.os));
    tab.addEventListener('keydown', event => {
      const keys = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1) + tabs.length) % tabs.length;
      select(tabs[next].dataset.os, true);
    });
  });
  doc.querySelectorAll('input[name="tool"], #dry-run').forEach(input => input.addEventListener('change', updateCommand));
  const detected = detectPlatform(nav);
  get('detect-note').textContent = detected ? `已识别 ${platforms[detected].name}，也可切换目标系统。` : '请按目标电脑选择系统，手机上仅查看指引。';

  doc.querySelectorAll('[data-copy]').forEach(button => button.addEventListener('click', async () => {
    const command = get(button.dataset.copy).textContent;
    try {
      await nav.clipboard.writeText(command);
      const toast = get('copy-feedback');
      toast.hidden = false;
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { toast.hidden = true; }, 2300);
    } catch {
      const dialog = get('copy-dialog');
      get('manual-command').value = command;
      dialog.showModal();
      get('manual-command').focus();
      get('manual-command').select();
    }
  }));
  get('close-copy-dialog').addEventListener('click', () => get('copy-dialog').close());
  select(current);

  return fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(8000) })
    .then(async response => {
      if (response.status === 404) releaseState = { kind: 'missing' };
      else if (!response.ok) releaseState = { kind: 'error' };
      else {
        const release = await response.json();
        releaseState = release.tag_name ? { kind: 'release', release } : { kind: 'error' };
      }
      showRelease();
    }).catch(() => { releaseState = { kind: 'error' }; showRelease(); });
}

if (typeof document !== 'undefined') init();
