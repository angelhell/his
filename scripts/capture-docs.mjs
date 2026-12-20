import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/usr/local/share/bun-global/node_modules/playwright');

const BASE_URL = process.env.APP_URL || 'http://127.0.0.1:3000';
const MEDIA_DIR = 'docs/media';
const TMP_VIDEO_DIR = `${MEDIA_DIR}/tmp-video`;

async function main() {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });

  const browser = await chromium.launch({
    executablePath:
      '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: TMP_VIDEO_DIR, size: { width: 1280, height: 800 } },
  });
  const page = await context.newPage();

  const pause = (ms = 900) => page.waitForTimeout(ms);

  await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
  await pause(1000);
  await page.screenshot({ path: `${MEDIA_DIR}/01-login.png` });

  await page.click('button[data-username="doctor"]');
  await pause(700);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await pause(1000);
  await page.screenshot({ path: `${MEDIA_DIR}/02-doctor-folders.png` });

  await page.click('a[href="/doctor/folders/1"]');
  await page.waitForLoadState('networkidle');
  await pause(1000);
  await page.screenshot({ path: `${MEDIA_DIR}/03-doctor-chart-prescriptions.png` });
  await page.evaluate(() => window.scrollTo({ top: 450, behavior: 'smooth' }));
  await pause(1000);

  await page.click('a[href="/doctor/prescriptions"]');
  await page.waitForLoadState('networkidle');
  await pause(1000);
  await page.screenshot({ path: `${MEDIA_DIR}/04-doctor-prescriptions.png` });

  await page.click('a[href="/doctor/medicines"]');
  await page.waitForLoadState('networkidle');
  await pause(900);

  await page.click('button.sidebar-btn');
  await page.waitForLoadState('networkidle');
  await pause(600);
  await page.click('button[data-username="receptionist"]');
  await pause(600);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await pause(1000);
  await page.screenshot({ path: `${MEDIA_DIR}/05-receptionist-desk.png` });

  await page.click('a[href="/receptionist/patients/PT-1042"]');
  await page.waitForLoadState('networkidle');
  await pause(900);

  await page.click('button.sidebar-btn');
  await page.waitForLoadState('networkidle');
  await pause(600);
  await page.click('button[data-username="admin"]');
  await pause(600);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await pause(1000);
  await page.screenshot({ path: `${MEDIA_DIR}/06-admin-console.png` });

  await page.click('a[href="/admin?tab=folders"]');
  await page.waitForLoadState('networkidle');
  await pause(900);
  await page.click('a[href="/admin?tab=staff"]');
  await page.waitForLoadState('networkidle');
  await pause(900);

  const videoPath = await page.video().path();
  await context.close();
  await browser.close();

  const webmPath = `${MEDIA_DIR}/walkthrough.webm`;
  fs.renameSync(videoPath, webmPath);
  fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });

  execFileSync('ffmpeg', [
    '-y',
    '-i',
    webmPath,
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-an',
    `${MEDIA_DIR}/walkthrough.mp4`,
  ]);

  execFileSync('ffmpeg', [
    '-y',
    '-i',
    webmPath,
    '-vf',
    'fps=6,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse',
    `${MEDIA_DIR}/walkthrough.gif`,
  ]);

  fs.rmSync(webmPath, { force: true });
  console.log('Updated screenshots and video walkthrough in docs/media/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
