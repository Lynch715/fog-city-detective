(() => {
  'use strict';

  const campaign = {"gameId":"fog-city-detective","gameName":"雾城档案","redeemUrl":"https://dadadagame.com/l/hKMVGRrfB9c1","lockAt":1797180569566,"exportSlots":["fog_city_active_case_v2","fog_city_scores_v2"],"exportPrefix":"fog_city_progress_v2_","exportGroup":"cases"};
  if (!campaign) return;
  const lockAt = new Date(campaign.lockAt).getTime();
  if (!Number.isFinite(lockAt) || !/^https:\/\/dadadagame\.com\/l\/[A-Za-z0-9_-]{12}$/.test(campaign.redeemUrl)) return;

  const elementId = 'dadadagame-player-notice';
  if (document.getElementById(elementId)) return;
  const storageKey = `dadadagame:player-notice:2026-12-campaign:${campaign.gameId}:dismissed`;
  let dismissedForVisit = false;
  let dismissed = false;
  try {
    dismissed = localStorage.getItem(storageKey) === 'yes';
  } catch {
    // Temporary dismissal still works if storage is unavailable.
  }
  let timer;
  let notice;

  function buildNotice() {
    const host = document.createElement('div');
    host.id = elementId;
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        [hidden] { display: none !important; }
        dialog {
          box-sizing: border-box;
          width: min(35rem, calc(100% - 1.5rem));
          max-width: none;
          max-height: calc(100% - 1.5rem);
          max-height: calc(100dvh - 1.5rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
          margin: auto;
          padding: 0;
          overflow: auto;
          border: 1px solid #d9e0d9;
          border-radius: 1rem;
          background: #fffdf8;
          color: #25332d;
          color-scheme: light;
          font: 1rem/1.58 system-ui, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
          box-shadow: 0 0.75rem 3rem #06191140;
          overscroll-behavior: contain;
        }
        dialog::backdrop { background: #0c211dd1; }
        :host([data-fallback]) { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center; background: #0c211dd1; }
        :host([data-fallback]) dialog[open] { position: relative; display: block; }
        article { padding: clamp(1rem, 4.5vw, 1.65rem); border-top: 0.3rem solid #2b6253; }
        h2 { margin: 0 0 0.85rem; color: #164638; font-size: 1.45rem; line-height: 1.3; }
        p { margin: 0.7rem 0; }
        a { color: #176450; font-weight: 650; text-underline-offset: 0.18em; overflow-wrap: anywhere; }
        .contact { padding: 0.66rem 0.8rem; background: #eef3ec; border-radius: 0.55rem; }
        .timer, #save-status { color: #46564d; font-size: 0.9rem; }
        time { font-variant-numeric: tabular-nums; white-space: nowrap; }
        .actions, footer { display: flex; flex-wrap: wrap; gap: 0.5rem; }
        footer { justify-content: flex-end; margin-block-start: 0.9rem; }
        button, .claim-link {
          box-sizing: border-box;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 2.75rem;
          padding: 0.42rem 0.8rem;
          border: 1px solid #2b6253;
          border-radius: 0.5rem;
          background: #fffdf8;
          color: #164638;
          font: inherit;
          font-weight: 650;
          cursor: pointer;
        }
        .claim-link { background: #2b6253; color: #fff; text-decoration: none; }
        button:disabled { opacity: 0.65; cursor: wait; }
        :focus-visible { outline: 3px solid #9d581d; outline-offset: 3px; }
        @media (max-width: 360px) { .actions > * { flex: 1 1 auto; } }
      </style>
      <dialog lang="zh-CN" aria-labelledby="notice-title">
        <article>
          <h2 id="notice-title" tabindex="-1" autofocus>游戏发布与老玩家补领公告</h2>
          <p>今后游戏的更新与发布都在 <a href="https://dadadagame.com/" target="_blank" rel="noopener noreferrer">dadadagame.com</a>。</p>
          <p>感谢老玩家一直以来的支持。你可以用当时购买的订单号补领《<span id="game-name"></span>》。小红书老玩家补领成功后，还会随机获赠另一款游戏的一次性兑换码。</p>
          <p class="contact">本人的游戏只在闲鱼【模拟游戏大全】和小红书【模拟游戏大全】发售。<br>交流QQ群：<strong>564813323</strong>。</p>
          <p class="timer" id="lock-countdown">距本公告固定展示还有 <time></time></p>
          <p class="timer" id="locked-notice" hidden>公告已固定展示，你仍可补领游戏和导出本机存档。</p>
          <div class="actions">
            <a class="claim-link" id="legacy-claim-link" target="_blank" rel="noopener noreferrer">老玩家补领</a>
            <button type="button" id="notice-save-export" aria-describedby="save-status">导出存档</button>
          </div>
          <p id="save-status" role="status" hidden></p>
          <footer>
            <button type="button" value="dismiss">倒计时结束前不再弹出</button>
            <button type="button" value="close">知道了</button>
          </footer>
        </article>
      </dialog>`;

    shadow.getElementById('game-name').textContent = campaign.gameName;
    shadow.getElementById('legacy-claim-link').href = campaign.redeemUrl;
    const dialog = shadow.querySelector('dialog');
    const footer = shadow.querySelector('footer');
    const countdown = shadow.getElementById('lock-countdown');
    const time = countdown.querySelector('time');
    const locked = shadow.getElementById('locked-notice');
    const exportButton = shadow.getElementById('notice-save-export');
    const status = shadow.getElementById('save-status');

    for (const type of ['keydown', 'keyup']) {
      dialog.addEventListener(type, event => event.stopPropagation());
    }
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      dismiss(false);
    });
    dialog.addEventListener('close', () => {
      if (Date.now() >= lockAt) updateNotice();
    });
    shadow.querySelector('[value="close"]').addEventListener('click', () => dismiss(false));
    shadow.querySelector('[value="dismiss"]').addEventListener('click', () => dismiss(true));
    exportButton.addEventListener('click', async () => {
      exportButton.disabled = true;
      status.hidden = false;
      status.textContent = '正在导出本机存档…';
      try {
        status.textContent = await exportSave();
      } catch (error) {
        status.textContent = error.message || '暂时无法导出存档，请稍后再试。';
      } finally {
        exportButton.disabled = false;
      }
    });
    return { host, shadow, dialog, footer, countdown, time, locked };
  }

  function dismiss(permanently) {
    if (Date.now() >= lockAt) {
      updateNotice();
      return;
    }
    dismissedForVisit = true;
    if (permanently) {
      dismissed = true;
      try {
        localStorage.setItem(storageKey, 'yes');
      } catch {
        // This visit can still be dismissed.
      }
    }
    if (notice.dialog.open) {
      if (notice.host.hasAttribute('data-fallback')) notice.dialog.removeAttribute('open');
      else notice.dialog.close();
    }
    notice.host.remove();
    updateNotice();
  }

  function countdownText(ms) {
    const seconds = Math.ceil(ms / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    return [hours, minutes, seconds % 60].map(value => String(value).padStart(2, '0')).join(':');
  }

  function updateNotice() {
    clearTimeout(timer);
    const remaining = lockAt - Date.now();
    const locked = remaining <= 0;
    if (!locked && (dismissed || dismissedForVisit)) {
      timer = setTimeout(updateNotice, Math.min(remaining, 60_000));
      return;
    }

    if (!notice) notice = buildNotice();
    if (!notice.host.isConnected) document.body.append(notice.host);
    if (locked && notice.footer.contains(notice.shadow.activeElement)) notice.shadow.getElementById('notice-title').focus();
    notice.footer.hidden = locked;
    notice.countdown.hidden = locked;
    notice.locked.hidden = !locked;
    if (!locked) notice.time.textContent = countdownText(remaining);

    if (!notice.dialog.open) {
      try {
        notice.dialog.showModal();
      } catch {
        notice.host.setAttribute('data-fallback', '');
        notice.dialog.setAttribute('open', '');
      }
    }
    if (!locked) timer = setTimeout(updateNotice, Math.min(remaining, 1000));
  }

  function readIndexedDB({ db, store, key }) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(db);
      request.onupgradeneeded = () => request.transaction.abort();
      request.onerror = () => request.error?.name === 'AbortError' ? resolve(null) : reject(request.error);
      request.onblocked = () => reject(new Error('存档正在其他页面使用，请稍后再试。'));
      request.onsuccess = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(store)) {
          database.close();
          resolve(null);
          return;
        }
        const get = database.transaction(store).objectStore(store).get(key);
        get.onsuccess = () => { database.close(); resolve(get.result); };
        get.onerror = () => { database.close(); reject(get.error); };
      };
    });
  }

  async function readSlot(slot) {
    if (slot.storage === 'indexedDB') return readIndexedDB(slot);
    return (slot.storage === 'sessionStorage' ? sessionStorage : localStorage).getItem(slot.key);
  }

  function downloadSave(contents, extension) {
    const file = new Blob([contents], { type: extension === 'json' ? 'application/json;charset=utf-8' : 'application/octet-stream' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${campaign.gameName}-存档.${extension}`;
    notice.dialog.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  function findExportHook(path) {
    if (!path?.length) return null;
    const owner = path.slice(0, -1).reduce((value, name) => value?.[name], window);
    const method = owner?.[path.at(-1)];
    return typeof method === 'function' ? method.bind(owner) : null;
  }

  async function exportSave() {
    const nativeRead = findExportHook(campaign.exportReadHook);
    if (nativeRead) {
      const raw = await nativeRead();
      if (raw == null || raw === '') return '这台设备还没有这款游戏的存档。';
      downloadSave(typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2), 'json');
      return '已导出本机存档。';
    }
    const nativeExport = findExportHook(campaign.exportHook);
    if (nativeExport) {
      await nativeExport();
      return '已交给游戏的存档导出功能。';
    }
    if (campaign.exportButton) {
      const nativeButton = document.querySelector(campaign.exportButton);
      if (nativeButton && !nativeButton.disabled) {
        nativeButton.click();
        return '已交给游戏的存档导出功能。';
      }
    }

    const slots = (campaign.exportSlots || []).map(slot => typeof slot === 'string' ? { key: slot } : slot);
    if (typeof campaign.exportPrefix === 'string' && campaign.exportPrefix.length >= 10) {
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (key?.startsWith(campaign.exportPrefix)) slots.push({ key });
      }
    }
    if (!slots.length) return '这款游戏未提供可在此处导出的本机存档。';
    const readable = await Promise.all(slots.map(async slot => [slot.slot || slot.key, await readSlot(slot)]));
    const saved = readable.filter(([, value]) => value != null && value !== '');
    if (!saved.length) return '这台设备还没有这款游戏的存档。';

    if (campaign.exportMode === 'raw') {
      const raw = saved[0][1];
      const extension = /^[a-z0-9]{1,8}$/i.test(campaign.exportExtension) ? campaign.exportExtension : 'json';
      downloadSave(typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2), extension);
    } else {
      const fields = Object.fromEntries(saved.map(([slot, raw]) => [slot, typeof raw === 'string' ? JSON.parse(raw) : raw]));
      const data = campaign.exportGroup ? { [campaign.exportGroup]: fields } : fields;
      downloadSave(JSON.stringify({ format: 'dadada-game-save', version: 1, game: campaign.gameId, data }, null, 2), 'json');
    }
    return '已导出本机存档。';
  }

  function start() {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) updateNotice(); });
    window.addEventListener('pageshow', updateNotice);
    updateNotice();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
