import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/usr/local/share/bun-global/node_modules/playwright');

const BASE_URL = process.env.DOCS_BASE_URL || 'http://127.0.0.1:3000';
const MEDIA_DIR = 'docs/media';
const TMP_VIDEO_DIR = `${MEDIA_DIR}/tmp-video`;

async function main() {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  for (const file of fs.readdirSync(MEDIA_DIR)) {
    if (file.endsWith('.png')) {
      fs.rmSync(`${MEDIA_DIR}/${file}`, { force: true });
    }
  }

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

  const pause = (ms = 850) => page.waitForTimeout(ms);

  // 1. Login screen
  await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
  await pause(800);
  await page.screenshot({ path: `${MEDIA_DIR}/01-login.png` });

  // 2. Pharmacy & Dispensing Queue (stock alerts + dispensing queue + inventory)
  await page.click('button[data-username="doctor"]');
  await pause(450);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await page.click('a[href="/pharmacy"]');
  await page.waitForLoadState('networkidle');
  await pause(950);
  await page.screenshot({ path: `${MEDIA_DIR}/02-pharmacy.png` });

  // 3. Oncologist Portal — Prescriptions & Refills Queue (safety alerts + pharmacy status)
  await page.click('a[href="/doctor/prescriptions"]');
  await page.waitForLoadState('networkidle');
  await pause(900);
  await page.screenshot({ path: `${MEDIA_DIR}/03-doctor-prescriptions.png` });

  // 4. Doctor Folder — Allergies & Safety Profile (Marcus Okafor, Severe Platinum allergy)
  await page.goto(`${BASE_URL}/doctor/folders/2`, { waitUntil: 'networkidle' });
  await pause(900);
  await page.screenshot({ path: `${MEDIA_DIR}/04-doctor-folder-allergies.png` });

  // 5. Inpatient Wards & Beds Board (live bed status + admissions)
  await page.click('a[href="/inpatient"]');
  await page.waitForLoadState('networkidle');
  await pause(900);
  await page.screenshot({ path: `${MEDIA_DIR}/05-inpatient-wards.png` });

  // 6. Printable Hospital Discharge Summary (ADM-2026-001)
  await page.click('a[href="/inpatient/admissions/1"]');
  await page.waitForLoadState('networkidle');
  await pause(850);
  await page.screenshot({ path: `${MEDIA_DIR}/06-discharge-summary.png` });

  // 7. Oncologist Portal — Diagnostics Board
  await page.click('a[href="/doctor/diagnostics"]');
  await page.waitForLoadState('networkidle');
  await pause(850);
  await page.screenshot({ path: `${MEDIA_DIR}/07-doctor-diagnostics.png` });

  // 8. Receptionist — Billing & Insurance Claims Workspace
  await page.click('button.sidebar-btn');
  await page.waitForLoadState('networkidle');
  await pause(450);
  await page.click('button[data-username="receptionist"]');
  await pause(450);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await page.click('a[href="/receptionist/billing"]');
  await page.waitForLoadState('networkidle');
  await pause(850);
  await page.screenshot({ path: `${MEDIA_DIR}/08-receptionist-billing.png` });

  // 9. Admin Console — Activity Audit Log (incl. PHARMACY & ALLERGY events)
  await page.click('button.sidebar-btn');
  await page.waitForLoadState('networkidle');
  await pause(450);
  await page.click('button[data-username="admin"]');
  await pause(450);
  await page.click('button[type="submit"]');
  await page.waitForLoadState('networkidle');
  await page.click('a[href="/admin?tab=audit"]');
  await page.waitForLoadState('networkidle');
  await pause(900);
  await page.screenshot({ path: `${MEDIA_DIR}/09-admin-audit.png` });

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
