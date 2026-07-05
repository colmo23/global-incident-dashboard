export function runIntro() {
  return new Promise(resolve => {
    const screen  = document.getElementById('intro-screen');
    const textEl  = document.getElementById('intro-text');
    const skipBtn = document.getElementById('intro-skip');

    let aborted = false;

    function finish() {
      if (aborted) return;
      aborted = true;
      cursor.remove();
      screen.classList.add('intro-fade-out');
      screen.addEventListener('transitionend', () => {
        screen.style.display = 'none';
        resolve();
      }, { once: true });
    }

    skipBtn.addEventListener('click', finish);

    // Blinking cursor element — re-appended to end of textEl after each segment
    const cursor = document.createElement('span');
    cursor.className = 'intro-cursor';

    function park() { textEl.appendChild(cursor); }

    const sleep = ms => new Promise(r => setTimeout(r, ms));

    async function type(text, delay = 32) {
      for (const ch of text) {
        if (aborted) return;
        if (ch === '\n') {
          textEl.insertBefore(document.createElement('br'), cursor);
        } else {
          textEl.insertBefore(document.createTextNode(ch), cursor);
        }
        await sleep(delay);
      }
    }

    async function typeSpan(text, cls, delay = 55) {
      const span = document.createElement('span');
      span.className = cls;
      textEl.insertBefore(span, cursor);
      for (const ch of text) {
        if (aborted) return;
        span.appendChild(document.createTextNode(ch));
        await sleep(delay);
      }
    }

    async function run() {
      park();

      await type('Every day ENEA Network Security systems monitor and protect millions of messages.');
      if (aborted) return;
      await sleep(750);

      await type('\n\nWhen something goes wrong they contact first line.');
      if (aborted) return;
      await sleep(650);

      await type('\n\nWhen that fails they contact second line.');
      if (aborted) return;
      await sleep(650);

      await type('\n\nWhen that fails they contact');
      if (aborted) return;
      await sleep(350);

      await type('.....', 290);
      if (aborted) return;
      await sleep(1100);

      await type('\n\n');
      await typeSpan('Engineering Maintenance', 'intro-em', 80);
      if (aborted) return;

      await sleep(2800);
      finish();
    }

    run();
  });
}
