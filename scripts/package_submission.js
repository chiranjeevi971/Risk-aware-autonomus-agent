/**
 * Project Submission Packager
 * Bundles all source code, tests, docs, benchmarks, and scripts into a clean ZIP archive
 * Excludes node_modules, .venv, *.sqlite, *.log, and caches.
 * Run via: npm run package
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const zipFile = path.join(distDir, 'Major_Project_Risk_Aware_AI_Agent_Submission.zip');

console.log('===============================================================================');
console.log('       MAJOR PROJECT SUBMISSION PACKAGER (ACADEMIC ARCHIVE BUILDER)           ');
console.log('===============================================================================\n');

if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

if (fs.existsSync(zipFile)) {
  console.log('[*] Removing existing archive...');
  fs.unlinkSync(zipFile);
}

console.log('[*] Compiling file list to include (excluding node_modules, venvs, and databases)...');

const stagingDir = path.join(distDir, 'staging');
if (fs.existsSync(stagingDir)) {
  fs.rmSync(stagingDir, { recursive: true, force: true });
}
fs.mkdirSync(stagingDir, { recursive: true });

const INCLUDED_DIRS = [
  'ai_service',
  'backend',
  'database',
  'docs',
  'evaluation',
  'frontend',
  'mock_sites',
  'scripts',
  '.github',
];

const INCLUDED_FILES = [
  'package.json',
  'package-lock.json',
  'README.md',
  '.env.example',
  '.gitignore',
  'docker-compose.yml',
  'pytest.ini',
];

// Helper recursive copy ignoring junk
function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    const base = path.basename(src);
    if (['node_modules', '.git', '__pycache__', '.pytest_cache', 'dist', 'build', 'uploads', 'logs', '.venv', 'venv'].includes(base)) {
      return;
    }
    fs.mkdirSync(dest, { recursive: true });
    for (const file of fs.readdirSync(src)) {
      copyRecursive(path.join(src, file), path.join(dest, file));
    }
  } else {
    const ext = path.extname(src);
    if (['.sqlite', '.sqlite-journal', '.sqlite-shm', '.sqlite-wal', '.log', '.DS_Store'].includes(ext)) {
      return;
    }
    fs.copyFileSync(src, dest);
  }
}

console.log('[*] Staging project files...');
for (const dir of INCLUDED_DIRS) {
  const src = path.join(rootDir, dir);
  if (fs.existsSync(src)) {
    copyRecursive(src, path.join(stagingDir, dir));
  }
}

for (const file of INCLUDED_FILES) {
  const src = path.join(rootDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(stagingDir, file));
  }
}

console.log('[*] Creating ZIP archive using PowerShell Compress-Archive...');
const psCommand = `powershell -Command "Compress-Archive -Path '${stagingDir}\\*' -DestinationPath '${zipFile}' -Force"`;

try {
  execSync(psCommand, { stdio: 'inherit' });
  const stat = fs.statSync(zipFile);
  const sizeMB = (stat.size / (1024 * 1024)).toFixed(2);

  // Clean staging
  fs.rmSync(stagingDir, { recursive: true, force: true });

  console.log('\n===============================================================================');
  console.log(` [✓] SUBMISSION ARCHIVE CREATED SUCCESSFULLY!`);
  console.log(` Path: ${zipFile}`);
  console.log(` Size: ${sizeMB} MB`);
  console.log(' Ready for university portal upload, examiner submission, or USB archive!');
  console.log('===============================================================================\n');
} catch (err) {
  console.error('[!] Failed to create ZIP archive:', err.message);
  process.exit(1);
}
