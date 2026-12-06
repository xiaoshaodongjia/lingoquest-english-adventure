import { createHash } from 'node:crypto';
import { mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const realRoot = await realpath(root);
const output = path.join(root, '_site');
const staticAssets = new Set([
  'assets/favicon.svg',
  'assets/island-map.svg',
  'assets/warmup/hello.svg',
  'assets/warmup/goodbye.svg',
  'assets/warmup/thanks.svg',
  'assets/warmup/water.svg',
  'assets/warmup/tea.svg',
  'assets/warmup/coffee.svg',
  'assets/warmup/please.svg',
  'assets/warmup/help.svg',
  'assets/foundation/sandwich.svg',
  'assets/foundation/station.svg',
  'assets/foundation/library.svg',
  'assets/foundation/museum.svg',
  'assets/foundation/number-5.svg',
  'assets/foundation/number-8.svg',
  'assets/foundation/number-10.svg',
  'assets/foundation/number-12.svg',
]);
const privateDirectories = new Set(['docs', 'tests', '__tests__', 'memory', 'backups']);
const expressionKeywords = new Set([
  'return',
  'throw',
  'case',
  'delete',
  'void',
  'typeof',
  'in',
  'of',
  'yield',
  'await',
  'else',
  'do',
  'new',
  'instanceof',
]);
const controlKeywords = new Set(['if', 'while', 'for', 'with', 'switch', 'catch']);

function regexMayFollow(token, tokens, delimiters) {
  const previous = tokens.at(-2);
  if (token.type === 'punctuation') {
    if (token.value === '(') delimiters.push({ token: '(', control: controlKeywords.has(previous?.value) });
    if (token.value === '[') delimiters.push({ token: '[' });
    if (token.value === '{') {
      const block =
        !previous ||
        [';', ')', '=>', 'else', 'try', 'finally', 'do'].includes(previous.value) ||
        previous.closesBlock;
      delimiters.push({ token: '{', block });
    }
    if ([')', ']', '}'].includes(token.value)) {
      const opening = delimiters.pop();
      token.closesBlock = token.value === '}' && opening?.block;
      return token.value === ')' ? opening?.control === true : token.closesBlock === true;
    }
    return !['.', '?.', '++', '--'].includes(token.value);
  }
  return token.type === 'word' && expressionKeywords.has(token.value);
}

function stringValue(raw) {
  const escapes = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', 0: '\0' };
  return raw.replace(
    /\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|(\r\n|[\r\n])|([\s\S]))/giu,
    (_, point, unicode, hex, continuation, character) =>
      point || unicode || hex
        ? String.fromCodePoint(parseInt(point || unicode || hex, 16))
        : continuation
          ? ''
          : (escapes[character] ?? character),
  );
}

// Literal text stays inert. Executable template expressions have their own
// tokens so a lazy import inside an interpolation still joins the module graph.
function nextToken(source, position, regexAllowed = true) {
  let index = position;
  while (index < source.length) {
    if (/\s/u.test(source[index])) {
      index += 1;
      continue;
    }
    if (source.startsWith('//', index)) {
      const end = source.indexOf('\n', index + 2);
      index = end < 0 ? source.length : end + 1;
      continue;
    }
    if (source.startsWith('/*', index)) {
      const end = source.indexOf('*/', index + 2);
      index = end < 0 ? source.length : end + 2;
      continue;
    }
    break;
  }
  if (index >= source.length) return null;
  const start = index;
  const character = source[index];
  if (character === '"' || character === "'") {
    index += 1;
    while (index < source.length) {
      if (source[index] === '\\') {
        index += 2;
        continue;
      }
      if (source[index++] === character) break;
    }
    return { type: 'string', value: stringValue(source.slice(start + 1, index - 1)), start, end: index };
  }
  if (character.charCodeAt(0) === 96) {
    const expressions = [];
    index += 1;
    while (index < source.length) {
      if (source[index] === '\\') {
        index += 2;
        continue;
      }
      if (source[index].charCodeAt(0) === 96) {
        index += 1;
        break;
      }
      if (source.startsWith('$' + '{', index)) {
        index += 2;
        let depth = 1;
        let mayUseRegex = true;
        const tokens = [];
        const delimiters = [];
        while (depth && index < source.length) {
          const token = nextToken(source, index, mayUseRegex);
          if (!token) {
            index = source.length;
            break;
          }
          if (token.type === 'punctuation' && token.value === '{') depth += 1;
          if (token.type === 'punctuation' && token.value === '}') depth -= 1;
          index = token.end;
          if (depth) {
            tokens.push(token);
            mayUseRegex = regexMayFollow(token, tokens, delimiters);
          }
        }
        expressions.push(tokens);
      } else index += 1;
    }
    return { type: 'template', value: '', expressions, start, end: index };
  }
  if (character === '/' && regexAllowed && source[index + 1] !== '=') {
    index += 1;
    let inClass = false;
    while (index < source.length) {
      if (source[index] === '\\') {
        index += 2;
        continue;
      }
      if (source[index] === '[') inClass = true;
      if (source[index] === ']') inClass = false;
      if (source[index++] === '/' && !inClass) break;
    }
    while (/[a-z]/iu.test(source[index] ?? '')) index += 1;
    return { type: 'regex', value: '', start, end: index };
  }
  if (/[$_\p{ID_Start}]/u.test(character)) {
    index += 1;
    while (/[$\u200c\u200d\p{ID_Continue}]/u.test(source[index] ?? '')) index += 1;
    return { type: 'word', value: source.slice(start, index), start, end: index };
  }
  if (/\d/u.test(character)) {
    index += 1;
    while (/[\w.]/u.test(source[index] ?? '')) index += 1;
    return { type: 'number', value: source.slice(start, index), start, end: index };
  }
  const operator = [
    '===',
    '!==',
    '>>>',
    '**=',
    '&&=',
    '||=',
    '??=',
    '==',
    '!=',
    '<=',
    '>=',
    '=>',
    '++',
    '--',
    '?.',
    '&&',
    '||',
    '??',
    '**',
    '+=',
    '-=',
    '*=',
    '/=',
    '<<',
    '>>',
    '%=',
  ].find((value) => source.startsWith(value, index));
  return { type: 'punctuation', value: operator || character, start, end: index + (operator?.length || 1) };
}

function moduleReferences(source) {
  const tokens = [];
  const delimiters = [];
  let position = 0;
  let regexAllowed = true;
  while (position < source.length) {
    const token = nextToken(source, position, regexAllowed);
    if (!token) break;
    tokens.push(token);
    position = token.end;
    regexAllowed = regexMayFollow(token, tokens, delimiters);
  }
  const references = new Map();
  function add(token, kind) {
    references.set(token.start, { ...token, kind });
  }
  function visit(group) {
    for (let index = 0; index < group.length; index += 1) {
      const token = group[index];
      if (token.type === 'template') token.expressions.forEach(visit);
      if (token.type !== 'word' || ['.', '?.'].includes(group[index - 1]?.value)) continue;
      if (
        token.value === 'new' &&
        group[index + 1]?.value === 'URL' &&
        group[index + 2]?.value === '(' &&
        group[index + 3]?.type === 'string' &&
        group[index + 4]?.value === ',' &&
        ['import', '.', 'meta', '.', 'url'].every(
          (value, offset) => group[index + 5 + offset]?.value === value,
        ) &&
        [')', ','].includes(group[index + 10]?.value)
      ) {
        add(group[index + 3], 'url');
      }
      if (!['import', 'export'].includes(token.value)) continue;
      const next = group[index + 1];
      if (token.value === 'import' && next?.type === 'string') {
        add(next, 'module');
        continue;
      }
      if (
        token.value === 'import' &&
        next?.value === '(' &&
        group[index + 2]?.type === 'string' &&
        [')', ','].includes(group[index + 3]?.value)
      ) {
        add(group[index + 2], 'module');
        continue;
      }
      if (
        !next ||
        (token.value === 'export'
          ? !['{', '*'].includes(next.value)
          : next.type !== 'word' && !['{', '*'].includes(next.value))
      )
        continue;
      for (let cursor = index + 1; cursor < group.length && group[cursor].value !== ';'; cursor += 1) {
        if (
          group[cursor].type === 'word' &&
          group[cursor].value === 'from' &&
          group[cursor + 1]?.type === 'string'
        ) {
          add(group[cursor + 1], 'module');
          break;
        }
      }
    }
  }
  visit(tokens);
  return [...references.values()].sort((first, second) => first.start - second.start);
}

function htmlValue(value) {
  const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
  return value.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|quot|apos|lt|gt));/giu, (_, hex, decimal, named) =>
    named ? entities[named.toLowerCase()] : String.fromCodePoint(parseInt(hex || decimal, hex ? 16 : 10)),
  );
}

function htmlReferences(source) {
  const references = [];
  for (const tag of source.matchAll(/<!--[\s\S]*?-->|<(?:script|link)\b(?:"[^"]*"|'[^']*'|[^'">])*?>/giu)) {
    if (tag[0].startsWith('<!--')) continue;
    for (const attribute of tag[0].matchAll(
      /(?:^|\s)(src|href)\s*=\s*(?:(["'])([\s\S]*?)\2|([^\s"'=<>\x60]+))/dgiu,
    )) {
      const range = attribute.indices[attribute[2] ? 3 : 4];
      references.push({
        kind: 'html',
        value: htmlValue(attribute[3] ?? attribute[4]),
        quote: attribute[2] || '"',
        start: tag.index + range[0] - (attribute[2] ? 1 : 0),
        end: tag.index + range[1] + (attribute[2] ? 1 : 0),
      });
    }
  }
  return references;
}

function publicKind(file) {
  const parts = file.split('/');
  if (
    parts.some((part) => part.startsWith('.') || privateDirectories.has(part.toLowerCase())) ||
    /\.(?:test|spec)\.m?js$/iu.test(file)
  )
    return null;
  if (file === 'index.html') return 'html';
  if (file.startsWith('src/') && /\.m?js$/u.test(file)) return 'module';
  if (file.startsWith('src/') && /\.css$/u.test(file)) return 'style';
  if (file.startsWith('content/units/') && /\.json$/u.test(file)) return 'json';
  if (file.startsWith('content/writing/') && /\.json$/u.test(file)) return 'json';
  if (file.startsWith('content/listening/') && /\.json$/u.test(file)) return 'json';
  if (/^content\/communication\/stage-[1-5]\.json$/u.test(file)) return 'json';
  if (/^content\/assessments\/[a-z0-9-]+\.json$/u.test(file)) return 'json';
  if (file === 'content/word-index.json' || file === 'content/word-examples-index.json') return 'json';
  if (staticAssets.has(file)) return 'asset';
  return null;
}

function resolveReference(reference, file) {
  const raw = reference.value;
  if (
    /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/iu.test(raw) ||
    (reference.kind === 'module' && !/^(?:\.{1,2}\/|\/)/u.test(raw))
  )
    return null;
  const pathname = decodeURIComponent(raw.split(/[?#]/u)[0]);
  if (!pathname || /[\u0000-\u001f\u007f\\]/u.test(pathname))
    throw new Error('Invalid local reference ' + raw + ' in ' + file);
  const parts = pathname.startsWith('/') ? [] : file.split('/').slice(0, -1);
  for (const part of pathname.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (!parts.length) throw new Error('Local reference escapes the project: ' + raw + ' in ' + file);
      parts.pop();
    } else parts.push(part);
  }
  const target = parts.join('/');
  const kind = publicKind(target);
  if (!kind || (reference.kind === 'module' && !['module', 'json'].includes(kind))) {
    throw new Error('Local reference is outside the public boundary: ' + raw + ' in ' + file);
  }
  return { target, kind, versioned: ['module', 'style', 'json'].includes(kind) };
}

const inputs = new Map();
const references = new Map();
async function visit(file, kind = publicKind(file)) {
  if (inputs.has(file)) return;
  if (!kind) throw new Error('File is outside the public boundary: ' + file);
  const resolved = await realpath(path.join(root, file));
  if (
    !resolved.startsWith(realRoot + path.sep) ||
    publicKind(path.relative(realRoot, resolved).split(path.sep).join('/')) !== kind
  ) {
    throw new Error('Local file resolves outside the public boundary: ' + file);
  }
  const contents = await readFile(resolved);
  if (kind === 'json') {
    try {
      JSON.parse(contents.toString('utf8'));
    } catch {
      throw new Error('Invalid public JSON content: ' + file);
    }
  }
  inputs.set(file, contents);
  const discovered =
    kind === 'module'
      ? moduleReferences(contents.toString('utf8'))
      : kind === 'html'
        ? htmlReferences(contents.toString('utf8'))
        : [];
  const local = discovered.map((reference) => ({
    ...reference,
    resolved: resolveReference(reference, file),
  }));
  references.set(file, local);
  for (const reference of local) {
    if (reference.resolved) await visit(reference.resolved.target, reference.resolved.kind);
  }
}

// Discover and validate every dependency before touching the previous release.
await visit('index.html');
for (const file of staticAssets) await visit(file, 'asset');
const publicFiles = [...inputs.keys()].sort();
const hash = createHash('sha256');
for (const file of publicFiles) {
  const contents = inputs.get(file);
  hash.update(file).update('\0').update(String(contents.length)).update('\0').update(contents).update('\0');
}
const cacheToken = hash.digest('hex').slice(0, 16);

function versionReference(reference) {
  const raw = reference.value;
  const hashIndex = raw.indexOf('#');
  const fragment = hashIndex < 0 ? '' : raw.slice(hashIndex);
  const withoutFragment = hashIndex < 0 ? raw : raw.slice(0, hashIndex);
  const queryIndex = withoutFragment.indexOf('?');
  const pathname = queryIndex < 0 ? withoutFragment : withoutFragment.slice(0, queryIndex);
  const query = new URLSearchParams(queryIndex < 0 ? '' : withoutFragment.slice(queryIndex + 1));
  query.set('v', cacheToken);
  return pathname + '?' + query + fragment;
}

const prepared = publicFiles.map((file) => {
  const contents = inputs.get(file);
  let source = contents;
  const local = references.get(file).filter((reference) => reference.resolved?.versioned);
  if (local.length) {
    source = contents.toString('utf8');
    for (const reference of local.toReversed()) {
      const quote = reference.quote || source[reference.start];
      const versioned = versionReference(reference);
      const escaped =
        reference.kind === 'html'
          ? versioned
              .replace(/&/gu, '&amp;')
              .replace(new RegExp(quote, 'gu'), quote === '"' ? '&quot;' : '&#39;')
          : versioned.replace(/\\/gu, '\\\\').replace(new RegExp(quote, 'gu'), '\\' + quote);
      source = source.slice(0, reference.start) + quote + escaped + quote + source.slice(reference.end);
    }
  }
  return [file, source];
});
await rm(output, { recursive: true, force: true });
for (const [file, contents] of prepared) {
  const destination = path.join(output, file);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, contents);
}
await writeFile(path.join(output, '.nojekyll'), '');
console.log('Built ' + publicFiles.length + ' public files in _site/ (cache version ' + cacheToken + ').');
console.log('Public files: ' + JSON.stringify(publicFiles));
