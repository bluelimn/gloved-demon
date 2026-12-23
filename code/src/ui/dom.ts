import { FONT_FAMILY } from '../fonts';

/**
 * 캔버스 위에 띄우는 HTML 창(이름 입력, 저장 코드 복사·붙여넣기, 확인) — 켈리game 에서 가져옴.
 * 캔버스에는 글자 입력칸이 없어서 태블릿 키보드·붙여넣기가 되는 진짜 입력칸을 잠깐 올린다.
 */
const COLORS = { bg: '#0b0a09', panel: '#2c241b', border: '#6e5c44', text: '#ece4d4', accent: '#d9a85b', dim: '#7f776b' };

interface DialogOptions {
  title: string;
  message?: string;
  input?: { value: string; multiline?: boolean; placeholder?: string; readOnly?: boolean; maxLength?: number };
  ok?: string;
  cancel?: string | null;
  copy?: boolean;
  /** 확인 단추 대신 고를 단추들(누르면 그 value 를 돌려준다). 마지막 것이 강조된다 */
  choices?: Array<{ label: string; value: string }>;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, style: Partial<CSSStyleDeclaration>, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e.style, style);
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label: string, primary: boolean): HTMLButtonElement {
  return el(
    'button',
    {
      font: `700 16px ${FONT_FAMILY}, sans-serif`,
      color: COLORS.text,
      background: primary ? '#5a4630' : COLORS.panel,
      border: `1px solid ${primary ? COLORS.accent : COLORS.border}`,
      borderRadius: '4px',
      padding: '10px 18px',
      marginLeft: '8px',
      cursor: 'pointer',
    },
    label,
  );
}

/** 창을 띄우고, 확인하면 입력값(입력칸이 없으면 '')을, 취소하면 null 을 돌려준다. */
export function openDialog(opts: DialogOptions): Promise<string | null> {
  return new Promise((resolve) => {
    const overlay = el('div', {
      position: 'fixed',
      inset: '0',
      zIndex: '20',
      background: 'rgba(0,0,0,0.72)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    });
    const box = el('div', {
      width: 'min(600px, 90vw)',
      background: COLORS.bg,
      border: `1px solid ${COLORS.border}`,
      borderRadius: '6px',
      padding: '18px',
      color: COLORS.text,
      font: `16px ${FONT_FAMILY}, sans-serif`,
      boxSizing: 'border-box',
    });
    box.append(el('div', { font: `700 18px ${FONT_FAMILY}, sans-serif`, color: COLORS.accent, marginBottom: '8px' }, opts.title));
    if (opts.message) box.append(el('div', { marginBottom: '10px', lineHeight: '1.55', whiteSpace: 'pre-wrap' }, opts.message));

    let field: HTMLInputElement | HTMLTextAreaElement | null = null;
    if (opts.input) {
      field = opts.input.multiline ? document.createElement('textarea') : document.createElement('input');
      Object.assign(field.style, {
        width: '100%',
        boxSizing: 'border-box',
        font: `15px ${opts.input.multiline ? 'monospace' : `${FONT_FAMILY}, sans-serif`}`,
        color: COLORS.text,
        background: '#000',
        border: `1px solid ${COLORS.dim}`,
        borderRadius: '4px',
        padding: '8px',
        userSelect: 'text',
        webkitUserSelect: 'text',
        height: opts.input.multiline ? '130px' : 'auto',
        wordBreak: 'break-all',
      } as Partial<CSSStyleDeclaration>);
      field.value = opts.input.value;
      if (opts.input.placeholder) field.placeholder = opts.input.placeholder;
      if (opts.input.readOnly) field.readOnly = true;
      if (opts.input.maxLength && field instanceof HTMLInputElement) field.maxLength = opts.input.maxLength;
      box.append(field);
    }
    const note = el('div', { color: COLORS.dim, minHeight: '18px', marginTop: '6px', fontSize: '14px' });
    box.append(note);

    const row = el('div', { display: 'flex', justifyContent: 'flex-end', marginTop: '8px' });
    const close = (value: string | null) => {
      overlay.remove();
      resolve(value);
    };
    if (opts.copy && field) {
      const copy = button('복사', false);
      copy.onclick = async () => {
        field!.select();
        try {
          await navigator.clipboard.writeText(field!.value);
          note.textContent = '복사했다 — 다른 기기의 「코드 불러오기」에 붙여 넣는다';
        } catch {
          document.execCommand('copy');
          note.textContent = '선택해 두었다 — 길게 눌러 복사한다';
        }
      };
      row.append(copy);
    }
    if (opts.cancel !== null) {
      const cancel = button(opts.cancel ?? '취소', false);
      cancel.onclick = () => close(null);
      row.append(cancel);
    }
    if (opts.choices?.length) {
      // 단추가 여럿이면 줄을 바꿔 쌓는다(좁은 화면)
      Object.assign(row.style, { flexWrap: 'wrap', gap: '8px 0' });
      opts.choices.forEach((c, i) => {
        const b = button(c.label, i === opts.choices!.length - 1);
        b.onclick = () => close(c.value);
        row.append(b);
      });
    } else {
      const ok = button(opts.ok ?? '확인', true);
      ok.onclick = () => close(field ? field.value : '');
      row.append(ok);
    }
    box.append(row);

    for (const type of ['pointerdown', 'pointerup', 'keydown', 'keyup', 'wheel']) {
      overlay.addEventListener(type, (e) => e.stopPropagation());
    }
    overlay.append(box);
    document.body.append(overlay);
    if (field && !opts.input?.readOnly) field.focus();
    else if (field) field.select();
  });
}
