const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const pkgPath = path.join(projectRoot, 'package.json');
const lockPath = path.join(projectRoot, 'package-lock.json');
const target = 'lovable';

function loadJSON(p) {
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function writeJSON(p, obj) {
  fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

function removeFromDeps(obj, name) {
  if (!obj || typeof obj !== 'object') return 0;
  let removed = 0;
  ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'].forEach((k) => {
    if (obj[k] && typeof obj[k] === 'object') {
      Object.keys(obj[k]).forEach((dep) => {
        if (dep.toLowerCase().includes(name)) {
          delete obj[k][dep];
          removed++;
        }
      });
    }
  });
  return removed;
}

function cleanLock(lock, name) {
  if (!lock || typeof lock !== 'object') return 0;
  let removed = 0;
  // remove from top-level dependencies
  if (lock.dependencies && typeof lock.dependencies === 'object') {
    Object.keys(lock.dependencies).forEach((k) => {
      if (k.toLowerCase().includes(name)) { delete lock.dependencies[k]; removed++; }
    });
  }
  // remove from packages map (lockfile v2/v3)
  if (lock.packages && typeof lock.packages === 'object') {
    Object.keys(lock.packages).forEach((k) => {
      const lowerKey = k.toLowerCase();
      const pkg = lock.packages[k];
      const nameField = pkg && pkg.name ? String(pkg.name).toLowerCase() : '';
      if (lowerKey.includes(name) || nameField.includes(name)) {
        delete lock.packages[k];
        removed++;
      }
    });
  }
  // remove node_modules entries (older lock formats keep node_modules keys)
  Object.keys(lock).forEach((k) => {
    if (k.toLowerCase().includes('node_modules') && k.toLowerCase().includes(name)) {
      delete lock[k]; removed++;
    }
  });
  return removed;
}

(function main(){
  console.log('Removing entries that include "' + target + '" from package.json and package-lock.json');
  const pkg = loadJSON(pkgPath);
  const lock = loadJSON(lockPath);
  let totalRemoved = 0;

  if (pkg) {
    const r = removeFromDeps(pkg, target);
    if (r) {
      writeJSON(pkgPath, pkg);
      console.log('Updated package.json, removed', r, 'entries');
      totalRemoved += r;
    } else {
      console.log('No entries found in package.json');
    }
  } else {
    console.log('package.json not found');
  }

  if (lock) {
    const r = cleanLock(lock, target);
    if (r) {
      writeJSON(lockPath, lock);
      console.log('Updated package-lock.json, removed', r, 'entries');
      totalRemoved += r;
    } else {
      console.log('No entries found in package-lock.json');
    }
  } else {
    console.log('package-lock.json not found');
  }

  // Also attempt to remove node_modules/lovable* directories
  const nmDir = path.join(projectRoot, 'node_modules');
  try {
    if (fs.existsSync(nmDir)) {
      const children = fs.readdirSync(nmDir);
      children.forEach((c) => {
        if (c.toLowerCase().includes(target)) {
          const full = path.join(nmDir, c);
          console.log('Removing directory', full);
          // recursive delete
          fs.rmSync(full, { recursive: true, force: true });
          totalRemoved++;
        }
      });
    }
  } catch (e) {
    console.error('Error while removing node_modules entries:', e.message);
  }

  console.log('Done. Total rough items removed or updated:', totalRemoved);
})();
