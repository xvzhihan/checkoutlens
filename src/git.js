import { isUtf8 } from 'node:buffer';
import { spawn } from 'node:child_process';

/** Read a whole Git snapshot without checking it out or decoding invalid bytes. */
export async function readGitPaths({ cwd = process.cwd(), ref = 'HEAD', staged = false } = {}) {
  if (!staged && (typeof ref !== 'string' || !ref || ref.startsWith('-') || ref.includes('\0'))) {
    throw new Error('Expected a non-empty Git revision that does not start with "-" or contain NUL.');
  }

  // --full-name only changes the output format. The :/ pathspec also includes
  // entries outside the current directory when invoked from a subdirectory.
  const args = staged
    ? ['ls-files', '--cached', '--full-name', '-z', '--', ':/']
    : ['ls-tree', '--full-tree', '-r', '-z', '--name-only', ref, '--'];
  const child = spawn('git', ['--no-pager', ...args], {
    cwd,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      // Deny transports even with Git versions that ignore GIT_NO_LAZY_FETCH.
      GIT_ALLOW_PROTOCOL: '',
      GIT_NO_LAZY_FETCH: '1',
      GIT_OPTIONAL_LOCKS: '0',
      GIT_TERMINAL_PROMPT: '0',
      GIT_LITERAL_PATHSPECS: '0',
    },
  });

  return new Promise((resolve, reject) => {
    const paths = [];
    const invalid = [];
    const pending = [];
    let previous;
    let diagnostic = '';
    child.on('error', err => {
      reject(new Error(`Cannot start Git in ${cwd}: ${err.message}`, { cause: err }));
    });
    child.stdout.on('error', reject);
    child.stderr.on('error', reject);
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', text => {
      if (diagnostic.length < 8192) diagnostic += text.slice(0, 8192 - diagnostic.length);
    });

    // Split on raw NUL bytes, since even newlines can be part of a Git name.
    // A single record (or UTF-8 code point) can span multiple pipe reads.
    child.stdout.on('data', chunk => {
      let start = 0;
      for (let end; (end = chunk.indexOf(0, start)) !== -1; start = end + 1) {
        const part = chunk.subarray(start, end);
        const name = pending.length ? Buffer.concat([...pending, part]) : part;
        pending.length = 0;
        // An unresolved index stores consecutive stages for the same path.
        if (staged && previous?.equals(name)) continue;
        previous = name;
        if (isUtf8(name)) paths.push(name.toString('utf8'));
        else invalid.push(name.toString('hex'));
      }
      if (start < chunk.length) pending.push(chunk.subarray(start));
    });

    child.on('close', (code, signal) => {
      if (code !== 0) {
        const reason = diagnostic.trim() || `Git terminated with ${signal ?? code}`;
        const hint = !staged && ref === 'HEAD' && reason.includes('HEAD')
          ? ' For a first commit, try --staged.' : '';
        reject(new Error(`Cannot read Git ${staged ? 'index' : 'tree'}: ${reason}${hint}`));
      } else if (pending.length) {
        reject(new Error('Git returned an incomplete path record.'));
      } else {
        resolve({ paths, invalid });
      }
    });
  });
}
