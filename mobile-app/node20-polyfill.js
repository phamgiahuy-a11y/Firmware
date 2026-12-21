// Polyfill ES2023 Array methods & Node 22 fs.promises.glob for Node 18 compatibility
if (!Array.prototype.toReversed) {
  Object.defineProperty(Array.prototype, 'toReversed', {
    value: function () {
      return this.slice().reverse();
    },
    configurable: true,
    writable: true,
  });
}

if (!Array.prototype.toSorted) {
  Object.defineProperty(Array.prototype, 'toSorted', {
    value: function (compareFn) {
      return this.slice().sort(compareFn);
    },
    configurable: true,
    writable: true,
  });
}

if (!Array.prototype.toSpliced) {
  Object.defineProperty(Array.prototype, 'toSpliced', {
    value: function (start, deleteCount, ...items) {
      const copy = this.slice();
      copy.splice(start, deleteCount, ...items);
      return copy;
    },
    configurable: true,
    writable: true,
  });
}

const fs = require('fs');
const fsPromises = require('fs/promises');
const path = require('path');

if (!fsPromises.glob) {
  async function* walk(dir, exclude) {
    let entries;
    try {
      entries = await fsPromises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (exclude && exclude(fullPath)) continue;
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        yield* walk(fullPath, exclude);
      } else {
        yield fullPath;
      }
    }
  }

  const globPolyfill = async function* (pattern, options = {}) {
    const cwd = options.cwd || process.cwd();
    const patterns = Array.isArray(pattern) ? pattern : [pattern];
    const exts = patterns
      .map((p) => {
        const m = p.match(/\.([a-zA-Z0-9]+)$/);
        return m ? '.' + m[1] : null;
      })
      .filter(Boolean);

    for await (const file of walk(cwd, options.exclude)) {
      if (exts.length === 0 || exts.some((ext) => file.endsWith(ext))) {
        yield path.relative(cwd, file);
      }
    }
  };

  fsPromises.glob = globPolyfill;
  if (fs.promises) {
    fs.promises.glob = globPolyfill;
  }
}

if (!URL.parse) {
  URL.parse = function (url, base) {
    try {
      return new URL(url, base);
    } catch {
      return null;
    }
  };
}

if (!URL.canParse) {
  URL.canParse = function (url, base) {
    try {
      new URL(url, base);
      return true;
    } catch {
      return false;
    }
  };
}

if (!Promise.withResolvers) { Promise.withResolvers = function () { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; }; }

const nodeCrypto = require('crypto');
if (!nodeCrypto.hash) { nodeCrypto.hash = function (alg, data, enc = 'hex') { const h = nodeCrypto.createHash(alg).update(data); return enc === 'buffer' ? h.digest() : h.digest(enc); }; }
