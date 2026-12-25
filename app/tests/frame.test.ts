// The sealed frame: the page the homepage builds (frameDocument.ts), the frame's own script (frame-loader.js) and the hosting
// file (frame/.htaccess). The script is a plain file, read as text and run on its own.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildFrameDocument, escapeForInlineScript } from '../src/platform/widgets/frameDocument';
import messages from '../src/platform/widgets/messages.json';

const WIDGETS = join(import.meta.dirname, '..', 'src', 'platform', 'widgets');
const loaderSource = readFileSync(join(WIDGETS, 'frame-loader.js'), 'utf8');
const htaccess = readFileSync(join(import.meta.dirname, '..', '..', 'frame', '.htaccess'), 'utf8');

interface Loader {
  start: (win: Window) => void;
  HOST_TYPES: string[];
  WEBRTC_MARK: string;
  FRAME_MARK: string;
}

const scope: Record<string, unknown> = {};
new Function('globalThis', loaderSource)(scope);
const loader = scope.fnxFrameLoader as Loader;

const NONCE = 'AbCdEfGhIjKlMnOpQrSt';
const declared = (address: string) => ({ address, reason: { en: 'r', ar: 'س' }, when: 'w' });
const page = (code = 'draw();', outside = [declared('https://api.example.com/data')]) =>
  buildFrameDocument({ code, outside, nonce: NONCE });

describe('the sealed frame page', () => {
  it('puts the browser rule first in the head, before any script and before the widget code', () => {
    const html = page('window.__widget = 1;');
    const head = html.slice(html.indexOf('<head>') + '<head>'.length);
    expect(head.trimStart().startsWith('<meta http-equiv="Content-Security-Policy"')).toBe(true);
    const rule = html.indexOf('Content-Security-Policy');
    expect(rule).toBeGreaterThan(-1);
    expect(rule).toBeLessThan(html.indexOf('<script'));
    expect(rule).toBeLessThan(html.indexOf('window.__widget'));
    expect(html.indexOf('fnxFrameLoader.start')).toBeLessThan(html.indexOf('window.__widget'));
  });

  it('provides the element #root before the scripts', () => {
    const html = page();
    expect(html.indexOf('<div id="root"></div>')).toBeGreaterThan(-1);
    expect(html.indexOf('<div id="root"></div>')).toBeLessThan(html.indexOf('<script'));
  });

  it('allows only the declared addresses, and none when none is declared', () => {
    const rule = (html: string) => /content="([^"]*)"/.exec(html)?.[1] ?? '';
    const one = rule(page());
    expect(one).toContain('connect-src https://api.example.com;');
    expect(one).toContain('img-src https://api.example.com;');
    expect(one).not.toContain('*');
    expect(one).toContain("default-src 'none'");
    expect(one).toContain(`script-src 'nonce-${NONCE}';`);
    expect(one).not.toContain("'unsafe-eval'");

    const none = rule(page('x', []));
    expect(none).toContain("connect-src 'none';");
    expect(none).toContain("img-src 'none';");
    expect(none).toContain("font-src 'none';");
    expect(none).toContain("media-src 'none';");
    expect(none).toContain(`script-src 'nonce-${NONCE}';`);

    const insecure = rule(page('x', [declared('http://plain.example.com'), declared('not an address')]));
    expect(insecure).toContain("connect-src 'none';");
  });

  it('inlines the widget code with every closing script tag escaped, so the page has one closing tag per script', () => {
    const code = 'const c = "<!--"; const a = "</script><script>alert(1)</script >"; const b = "</SCRIPT>";';
    expect(escapeForInlineScript(code)).not.toMatch(/<\/script/i);
    const html = page(code);
    expect(html.match(/<\/script/gi)).toHaveLength(2);
    // Two script tags of the page plus the `<script>` text inside the widget's code, which is harmless once `<!--` and `</script` are escaped.
    expect(html.match(/<script/gi)).toHaveLength(3);
    expect(html).not.toContain('<!--');
    expect(html).toContain('<\\/script><script>alert(1)<\\/script >');
  });

  it('writes <!-- only where a later <script would stop the closing tag from ending the script', () => {
    const doubled = 'var s = "<!--<script>x";';
    expect(escapeForInlineScript(doubled)).toBe('var s = "<\\!--<script>x";');
    // the page reads back two scripts, the second one holding the widget's code
    const parsed = new DOMParser().parseFromString(page(doubled), 'text/html');
    const scripts = [...parsed.querySelectorAll('script')];
    expect(scripts).toHaveLength(2);
    expect(scripts[1]?.textContent).toBe(escapeForInlineScript(doubled));
    expect(new Function(`${escapeForInlineScript(doubled)} return s;`)()).toBe('<!--<script>x');
  });

  it('leaves <!-- alone when no <script> follows, in a string and in code that is not a string', () => {
    expect(escapeForInlineScript('var s = "a<!--b";')).toBe('var s = "a<!--b";');
    expect(escapeForInlineScript('var r = a<!--b;')).toBe('var r = a<!--b;');
    const parsed = new DOMParser().parseFromString(page('var s = "a<!--b";'), 'text/html');
    const scripts = [...parsed.querySelectorAll('script')];
    expect(scripts).toHaveLength(2);
    expect(scripts[1]?.textContent).toBe('var s = "a<!--b";');
  });

  describe('with the shared React file', () => {
    const REACT = 'globalThis.React = { version: "x" }; var s = "</script>";';
    const scripts = (html: string) => [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('script')];

    it('writes it as its own script after the frame loader and before the widget code, with the same key', () => {
      const html = buildFrameDocument({ code: 'draw();', outside: [], nonce: NONCE, react: REACT });
      const found = scripts(html);
      expect(found).toHaveLength(3);
      expect(found[0]?.textContent).toContain('fnxFrameLoader.start');
      expect(found[1]?.textContent).toContain('globalThis.React');
      expect(found[2]?.textContent).toBe('draw();');
      for (const script of found) expect(script.getAttribute('nonce')).toBe(NONCE);
    });

    it('escapes it like the widget code', () => {
      const html = buildFrameDocument({ code: 'x', outside: [], nonce: NONCE, react: REACT });
      expect(html).toContain(escapeForInlineScript(REACT));
      expect(html).not.toContain(REACT);
      expect(html.match(/<\/script/gi)).toHaveLength(3);
    });

    it('adds no script when it is not given, and leaves the browser rule as it is', () => {
      expect(scripts(page())).toHaveLength(2);
      const rule = (html: string) => /content="([^"]*)"/.exec(html)?.[1];
      expect(rule(buildFrameDocument({ code: 'draw();', outside: [], nonce: NONCE, react: REACT }))).toBe(
        rule(buildFrameDocument({ code: 'draw();', outside: [], nonce: NONCE })),
      );
    });
  });

  it('refuses a key too short to be random', () => {
    expect(() => buildFrameDocument({ code: '', outside: [], nonce: 'abc' })).toThrow();
  });
});

/** A real frame window with the loader started on it; `widget` is a listener the widget would add, added after the loader. */
function startedFrame() {
  const iframe = document.createElement('iframe');
  document.body.append(iframe);
  const win = iframe.contentWindow as Window;
  win.document.body.innerHTML = '<div id="root"></div>';
  loader.start(win);
  const widget = vi.fn();
  win.addEventListener('message', widget);
  const root = win.document.getElementById('root') as HTMLElement;
  /** Dispatches a message event on the frame's window as the browser would, from the given sender. */
  const parent = win.parent;
  const deliver = (data: unknown, source: MessageEventSource | null) =>
    win.dispatchEvent(new MessageEvent('message', { data, source, origin: 'null' }));
  return { win, parent, widget, root, deliver, remove: () => iframe.remove() };
}

describe('the frame script', () => {
  it('lets the widget hear a message from the parent window and nothing from any other sender', () => {
    const frame = startedFrame();
    const theme = { type: 'fnx:theme', mode: 'dark', variables: { '--fnx-color-text': '#fff' } };
    frame.deliver(theme, frame.parent);
    expect(frame.widget).toHaveBeenCalledTimes(1);
    frame.widget.mockClear();
    const stranger = document.createElement('iframe');
    document.body.append(stranger);
    for (const source of [frame.win, null, stranger.contentWindow]) frame.deliver(theme, source);
    stranger.remove();
    expect(frame.widget).not.toHaveBeenCalled();
    frame.remove();
  });

  it("stops the widget's own message to itself, a save and a ready included", () => {
    const frame = startedFrame();
    frame.deliver({ type: 'fnx:save', settings: { a: 1 } }, frame.win);
    frame.deliver({ type: 'fnx:ready' }, frame.win);
    expect(frame.widget).not.toHaveBeenCalled();
    frame.remove();
  });

  it('passes the widget only settings, size, language and theme from the parent', () => {
    const frame = startedFrame();
    expect(loader.HOST_TYPES).toEqual(
      ['settings', 'size', 'language', 'theme'].map((name) => messages.messages.find((m) => m.name === name)?.type),
    );
    for (const type of loader.HOST_TYPES) frame.deliver({ type }, frame.parent);
    expect(frame.widget).toHaveBeenCalledTimes(loader.HOST_TYPES.length);
    frame.widget.mockClear();
    for (const data of [{ type: 'fnx:save', settings: {} }, { type: 'fnx:ready' }, { type: 'other' }, 'text', null, [1]]) {
      frame.deliver(data, frame.parent);
    }
    expect(frame.widget).not.toHaveBeenCalled();
    frame.remove();
  });

  it('puts only the page variables of a theme on the widget root', () => {
    const frame = startedFrame();
    frame.deliver(
      { type: 'fnx:theme', mode: 'light', variables: { '--fnx-color-text': '#111', color: 'red', '--other': 'x', '--fnx-radius': 4 } },
      frame.parent,
    );
    expect(frame.root.style.getPropertyValue('--fnx-color-text')).toBe('#111');
    expect(frame.root.style.getPropertyValue('--other')).toBe('');
    expect(frame.root.style.color).toBe('');
    expect(frame.root.style.getPropertyValue('--fnx-radius')).toBe('');
    frame.remove();
  });

  it('does not set a theme sent from a sender other than the parent', () => {
    const frame = startedFrame();
    frame.deliver({ type: 'fnx:theme', mode: 'dark', variables: { '--fnx-color-text': '#fff' } }, frame.win);
    expect(frame.root.style.getPropertyValue('--fnx-color-text')).toBe('');
    frame.remove();
  });
});

describe('links inside the frame', () => {
  /** A started frame holding a link, a target for each way a link can name one, and a record of what the page's own click listener saw. */
  function linkFrame(linkHtml: string) {
    const frame = startedFrame();
    const scrolled: string[] = [];
    (frame.win as unknown as { Element: typeof Element }).Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.id || this.getAttribute('name') || this.tagName);
    };
    frame.win.document.body.insertAdjacentHTML('beforeend', `${linkHtml}<p id="x">x</p><p id="a b">spaced</p><a name="anchor">anchor</a>`);
    const link = frame.win.document.getElementById('link') as HTMLElement;
    const seenByPage: boolean[] = [];
    frame.win.document.addEventListener('click', (event) => {
      seenByPage.push(event.defaultPrevented);
      event.preventDefault();
    });
    const click = (target: Element = link) => target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return { ...frame, scrolled, seenByPage, click, link };
  }

  it('keeps a click on a # link in the frame and scrolls its target into view', () => {
    const frame = linkFrame('<a id="link" href="#x">go</a>');
    frame.click();
    expect(frame.seenByPage).toEqual([true]);
    expect(frame.scrolled).toEqual(['x']);
    frame.remove();
  });

  it('finds the target by a decoded id, by a link name, and still stops a # link whose target is missing', () => {
    for (const [href, expected] of [
      ['#a%20b', ['a b']],
      ['#anchor', ['anchor']],
      ['#nothing', []],
      ['#', []],
      ['#%E0%A4%A', []],
    ] as const) {
      const frame = linkFrame(`<a id="link" href="${href}">go</a>`);
      frame.click();
      expect(frame.seenByPage).toEqual([true]);
      expect(frame.scrolled).toEqual(expected);
      frame.remove();
    }
  });

  it('stops a click on an element inside a # link', () => {
    const frame = linkFrame('<a id="link" href="#x"><b id="inner">go</b></a>');
    frame.click(frame.win.document.getElementById('inner') as Element);
    expect(frame.seenByPage).toEqual([true]);
    expect(frame.scrolled).toEqual(['x']);
    frame.remove();
  });

  it('leaves links to other addresses alone, a page address with a # included', () => {
    for (const href of ['https://other.example/', 'https://other.example/#x', '/page#x', 'page', '']) {
      const frame = linkFrame(`<a id="link" href="${href}">go</a>`);
      frame.click();
      expect(frame.seenByPage).toEqual([false]);
      expect(frame.scrolled).toEqual([]);
      frame.remove();
    }
  });

  it('leaves a click outside any link alone', () => {
    const frame = linkFrame('<a id="link" href="#x">go</a>');
    frame.click(frame.win.document.getElementById('x') as Element);
    expect(frame.seenByPage).toEqual([false]);
    frame.remove();
  });
});

describe('WebRTC in the frame', () => {
  it('replaces every WebRTC constructor with one that throws and reports the use on the console, and the widget cannot put it back', () => {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const win = iframe.contentWindow as Window;
    win.document.body.innerHTML = '<div id="root"></div>';
    const debug = vi.fn();
    Object.defineProperty(win, 'console', { value: { debug }, configurable: true });
    loader.start(win);
    const target = win as unknown as Record<string, unknown>;
    for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel']) {
      expect(() => new (target[name] as new () => unknown)()).toThrow();
      expect(debug).toHaveBeenCalledWith(`${loader.WEBRTC_MARK}${name}`);
      expect(() => {
        target[name] = class {};
      }).toThrow();
    }
    iframe.remove();
  });

  it('lets the browser rule stay at default-src none, which does not cover an empty or srcdoc frame', () => {
    const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(page())?.[1] ?? '';
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toMatch(/frame-src|child-src/);
  });
});

describe('nested frames in the frame', () => {
  function started(before?: (win: Window & typeof globalThis) => void) {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const win = iframe.contentWindow as Window & typeof globalThis;
    before?.(win);
    win.document.body.innerHTML = '<div id="root"></div>';
    const debug = vi.fn();
    Object.defineProperty(win, 'console', { value: { debug }, configurable: true });
    loader.start(win);
    return { win, debug, remove: () => iframe.remove() };
  }

  it('refuses every way to make a frame, object or embed and reports it on the console', () => {
    const { win, debug, remove } = started();
    const doc = win.document;
    const root = doc.getElementById('root') as HTMLElement;
    const attempts: Array<[string, () => unknown]> = [
      ['createElement', () => doc.createElement('iframe')],
      ['createElement', () => doc.createElement('OBJECT')],
      ['createElement', () => doc.createElement('embed')],
      ['createElementNS', () => doc.createElementNS('http://www.w3.org/1999/xhtml', 'x:iframe')],
      [
        'innerHTML',
        () => {
          root.innerHTML = '<iframe srcdoc="<p>x</p>"></iframe>';
        },
      ],
      [
        'outerHTML',
        () => {
          root.outerHTML = '<div><IFRAME></IFRAME></div>';
        },
      ],
      ['insertAdjacentHTML', () => root.insertAdjacentHTML('beforeend', '<object data="x"></object>')],
      ['createContextualFragment', () => doc.createRange().createContextualFragment('<embed src="x">')],
      ['parseFromString', () => new win.DOMParser().parseFromString('<iframe></iframe>', 'text/html')],
      ['write', () => doc.write('<frameset></frameset>')],
    ];
    for (const [way, attempt] of attempts) {
      debug.mockClear();
      expect(attempt).toThrow('nested frame');
      expect(debug).toHaveBeenCalledWith(`${loader.FRAME_MARK}${way}`);
    }
    expect(root.querySelector('iframe, object, embed')).toBeNull();
    remove();
  });

  it('refuses a frame whose tag name ends at "/" or the end of the text, and lets a custom element named frame-... through', () => {
    const { win, debug, remove } = started();
    const root = win.document.getElementById('root') as HTMLElement;
    expect(() => {
      root.innerHTML = '<iframe/onload=alert(1)>';
    }).toThrow('nested frame');
    expect(() => {
      root.innerHTML = '<p>x</p><iframe';
    }).toThrow('nested frame');
    expect(() => root.insertAdjacentHTML('beforeend', '<object')).toThrow('nested frame');
    debug.mockClear();
    for (const name of ['frame-card', 'object-list', 'embed-box']) {
      root.innerHTML = `<${name}>a</${name}>`;
      expect(root.querySelector(name)?.textContent).toBe('a');
      expect(win.document.createElement(name).localName).toBe(name);
    }
    expect(debug).not.toHaveBeenCalled();
    remove();
  });

  it('checks the text it passes on: an object that answers "div" first and "iframe" second is refused or harmless', () => {
    const { win, debug, remove } = started();
    const doc = win.document;
    const root = doc.getElementById('root') as HTMLElement;
    const twoFaced = (first: string, second: string) => {
      let calls = 0;
      return { toString: () => (calls++ === 0 ? first : second) };
    };
    expect(() => doc.createElement(twoFaced('div', 'iframe') as unknown as string)).not.toThrow();
    expect(root.querySelector('iframe')).toBeNull();
    const made = doc.createElement(twoFaced('div', 'iframe') as unknown as string);
    expect(made.localName).toBe('div');
    root.innerHTML = twoFaced('<p>a</p>', '<iframe></iframe>') as unknown as string;
    expect(root.querySelector('iframe')).toBeNull();
    expect(root.querySelector('p')).not.toBeNull();
    root.insertAdjacentHTML('beforeend', twoFaced('<i></i>', '<object></object>') as unknown as string);
    expect(root.querySelector('object')).toBeNull();
    expect(() => doc.createElement(twoFaced('iframe', 'div') as unknown as string)).toThrow('nested frame');
    expect(() => doc.createElement(new String('iframe') as unknown as string)).toThrow('nested frame');
    expect(() => doc.createElement({ [Symbol.toPrimitive]: () => 'iframe' } as unknown as string)).toThrow('nested frame');
    expect(() => doc.createElement(Symbol('iframe') as unknown as string)).not.toThrow('nested frame');
    expect(debug).toHaveBeenCalled();
    remove();
  });

  it('keeps null as an empty text for innerHTML', () => {
    const { win, remove } = started();
    const root = win.document.getElementById('root') as HTMLElement;
    root.innerHTML = '<p>x</p>';
    root.innerHTML = null as unknown as string;
    expect(root.innerHTML).toBe('');
    remove();
  });

  it('refuses insertHTML in editable text, and lets other commands through', () => {
    // jsdom has no `execCommand`.
    const { win, debug, remove } = started((frame) => {
      Object.defineProperty(frame.Document.prototype, 'execCommand', { value: () => true, configurable: true, writable: true });
    });
    const doc = win.document;
    expect(() => doc.execCommand('insertHTML', false, '<iframe></iframe>')).toThrow('nested frame');
    expect(() => doc.execCommand('INSERTHTML', false, '<embed src="x">')).toThrow('nested frame');
    expect(debug).toHaveBeenCalledWith(`${loader.FRAME_MARK}execCommand`);
    expect(() => doc.execCommand('insertHTML', false, '<b>x</b>')).not.toThrow();
    expect(() => doc.execCommand('insertText', false, '<iframe>')).not.toThrow();
    remove();
  });

  it('refuses an XSLT result that holds a frame', () => {
    const iframe = document.createElement('iframe');
    document.body.append(iframe);
    const win = iframe.contentWindow as Window & typeof globalThis;
    win.document.body.innerHTML = '<div id="root"></div>';
    const debug = vi.fn();
    Object.defineProperty(win, 'console', { value: { debug }, configurable: true });
    const result = (names: string[]) => ({ querySelectorAll: () => names.map((localName) => ({ localName })) });
    class Fake {
      transformToFragment(names: string[]) {
        return result(names);
      }
      transformToDocument(names: string[]) {
        return { ...result(names), documentElement: { localName: 'html' } };
      }
    }
    Object.defineProperty(win, 'XSLTProcessor', { value: Fake, configurable: true });
    loader.start(win);
    const processor = new (win as unknown as { XSLTProcessor: typeof Fake }).XSLTProcessor();
    expect(() => processor.transformToFragment(['p', 'iframe'])).toThrow('nested frame');
    expect(() => processor.transformToDocument(['object'])).toThrow('nested frame');
    expect(debug).toHaveBeenCalledWith(`${loader.FRAME_MARK}transformToFragment`);
    expect(processor.transformToFragment(['p', 'span'])).toBeDefined();
    iframe.remove();
  });

  it('removes a frame element that still appears, on the document and on a shadow root, and reports it', async () => {
    const { win, debug, remove } = started();
    const doc = win.document;
    const root = doc.getElementById('root') as HTMLElement;
    // A frame element made before the loader ran is the stand-in for one that got past the refusals.
    const outside = document.createElement('iframe');
    const host = doc.createElement('div');
    root.append(host);
    const shadow = host.attachShadow({ mode: 'closed' });
    shadow.append(outside.cloneNode());
    const wrapper = doc.createElement('div');
    root.append(wrapper);
    wrapper.append(doc.importNode(outside.cloneNode(), true));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(shadow.querySelector('iframe')).toBeNull();
    expect(wrapper.querySelector('iframe')).toBeNull();
    expect(debug).toHaveBeenCalledWith(`${loader.FRAME_MARK}observer`);
    remove();
  });

  it('refuses a frame by a name that cannot be undone on attachShadow', () => {
    const { win, remove } = started();
    expect(() => Object.defineProperty(win.Element.prototype, 'attachShadow', { value: () => null })).toThrow();
    remove();
  });

  it('leaves other elements and markup alone', () => {
    const { win, debug, remove } = started();
    const root = win.document.getElementById('root') as HTMLElement;
    root.innerHTML = '<p>an <b>iframe</b> is a frame</p>';
    root.insertAdjacentHTML('beforeend', '<span>x</span>');
    root.append(win.document.createElement('canvas'));
    expect(root.querySelectorAll('p, span, canvas')).toHaveLength(3);
    expect(debug).not.toHaveBeenCalled();
    remove();
  });

  it('cannot be undone by the widget, and the frame elements show no window', () => {
    const { win, remove } = started();
    const proto = win.Document.prototype as unknown as Record<string, unknown>;
    expect(() => {
      proto.createElement = () => null;
    }).toThrow();
    expect(() => Object.defineProperty(win.Document.prototype, 'createElement', { value: () => null })).toThrow();
    expect(() => Object.defineProperty(win.Element.prototype, 'innerHTML', { value: '' })).toThrow();
    const descriptor = Object.getOwnPropertyDescriptor(win.HTMLIFrameElement.prototype, 'contentWindow');
    expect(descriptor?.configurable).toBe(false);
    expect(descriptor?.get?.call({})).toBeNull();
    remove();
  });
});

describe('the hosting file', () => {
  it('gives no cross-origin answer, sets nosniff and hides the upload list', () => {
    expect(htaccess).not.toContain('Access-Control-Allow-Origin');
    expect(htaccess).toContain('X-Content-Type-Options "nosniff"');
    expect(htaccess).toContain('<Files ".fnx-upload.json">');
    expect(htaccess).toContain('Options -Indexes');
  });

  it('refuses dotfiles with a rewrite before anything else, and keeps the Require rules', () => {
    expect(htaccess).toContain('RewriteEngine On');
    expect(htaccess.indexOf('RewriteRule (^|/)\\. - [F,L]')).toBeGreaterThan(htaccess.indexOf('RewriteEngine On'));
    expect(htaccess.indexOf('RewriteRule (^|/)\\. - [F,L]')).toBeLessThan(htaccess.indexOf('<Files '));
    expect(htaccess).toMatch(/<FilesMatch "\^\\\.">[\s\S]*Require all denied/);
  });
});
