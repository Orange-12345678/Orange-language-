// Website only: lets people install Orange Studio as an app from their web browser.
// A web app gets its own window and icon (Dock, Launchpad, Start menu) and works offline, and
// because it isn't a downloaded program, Macs and Windows don't show a security warning for it.
(() => {
  const S = window.orangeStudioApi;
  if (!S) return;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* works without it, just not offline */ });
  if (standalone) return; // already the app

  const ua = navigator.userAgent;
  const isFirefox = /Firefox\//.test(ua);
  const isSafari = /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\//.test(ua);
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let prompt = null;

  const btn = S.el('button', 'btn2 installbtn');
  btn.type = 'button'; btn.id = 'installApp';
  btn.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10M7.5 9.5 12 14l4.5-4.5M5 19h14"/></svg><span>Install app</span>';
  const settings = S.$('settingsBtn');
  settings.parentNode.insertBefore(btn, settings);

  function help() {
    let d = S.$('installDlg');
    if (!d) {
      d = S.el('dialog', 'tool'); d.id = 'installDlg'; d.setAttribute('aria-labelledby', 'installTitle');
      document.body.append(d);
      d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    }
    const steps = isIOS
      ? '<li>Tap the <b>Share</b> button at the bottom of Safari.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>'
      : isSafari
        ? '<li>In the menu bar, choose <b>File</b> → <b>Add to Dock</b> (macOS Sonoma or newer).</li><li>Click <b>Add</b>. Orange Studio appears in your Dock and Launchpad.</li>'
        : isFirefox
          ? '<li>Firefox can\'t install web apps. Open this page in <b>Chrome</b>, <b>Edge</b> or <b>Safari</b>, then click <b>Install app</b> again.</li>'
          : '<li>Click the install icon at the right end of the address bar (a screen with a down arrow), or open the browser menu (⋮) and choose <b>Install Orange Studio</b> (in some versions it is under <b>Cast, save and share</b>).</li><li>Click <b>Install</b>.</li>';
    d.innerHTML = `<div class="toolhead"><h2 id="installTitle">Install Orange Studio</h2><button type="button" class="btn2" id="installClose">Close</button></div>
<div class="toolbody"><p class="hint2">Install Orange Studio as an app from your web browser. It gets its own window and icon, works without the internet, and opens your .orange files. Your computer won't show a security warning, because it isn't a downloaded program.</p>
<ol class="installsteps">${steps}</ol>
<p class="hint2">Your projects stay on this computer, in the same place as when you use Orange Studio here in the browser.</p></div>`;
    S.$('installClose').onclick = () => d.close();
    if (!d.open) d.showModal();
  }
  btn.addEventListener('click', async () => {
    if (prompt) {
      prompt.prompt();
      const choice = await prompt.userChoice.catch(() => null);
      if (choice && choice.outcome === 'accepted') btn.remove();
      prompt = null;
    } else help();
  });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
  window.addEventListener('appinstalled', () => { btn.remove(); S.toast('Orange Studio is installed. Open it from your apps.'); });
  if (/[?&]install\b/.test(location.search)) setTimeout(() => (prompt ? btn.click() : help()), 600);
})();
