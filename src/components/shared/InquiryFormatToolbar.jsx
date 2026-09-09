import { useState } from 'react';
import {
  BoldIcon,
  ListBulletIcon,
  NumberedListIcon,
  MinusIcon,
} from '@heroicons/react/24/outline';

function wrapSelection(textarea, before, after = before) {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const value = textarea.value;
  const selected = value.slice(start, end) || 'text';
  const next = value.slice(0, start) + before + selected + after + value.slice(end);
  return { next, cursor: start + before.length + selected.length + after.length };
}

function insertAt(textarea, snippet) {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const value = textarea.value;
  const next = value.slice(0, start) + snippet + value.slice(end);
  return { next, cursor: start + snippet.length };
}

function prefixLines(textarea, prefixFn) {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const value = textarea.value;
  const selected = value.slice(start, end);
  const selStart = selected ? start : value.lastIndexOf('\n', start - 1) + 1;
  const selEnd = selected
    ? end
    : value.indexOf('\n', start) === -1
      ? value.length
      : value.indexOf('\n', start);
  const block = value.slice(selStart, selEnd);
  const newBlock = block.split('\n').map((line, i) => {
    const stripped = line.replace(/^[-*•]\s*/, '').replace(/^\d+[.)]\s*/, '').trim();
    return prefixFn(stripped || 'List item', i);
  }).join('\n');
  const result = value.slice(0, selStart) + newBlock + value.slice(selEnd);
  return { next: result, cursor: selStart + newBlock.length };
}

const TOOLS = [
  { id: 'bold', label: 'Bold', icon: BoldIcon, hint: 'Wrap selection in **bold**' },
  { id: 'bullet', label: 'Bullet list', icon: ListBulletIcon },
  { id: 'number', label: 'Numbered list', icon: NumberedListIcon },
  { id: 'divider', label: 'Divider', icon: MinusIcon },
];

export default function InquiryFormatToolbar({ textareaRef, onChange }) {
  const apply = (toolId) => {
    const el = textareaRef.current;
    if (!el) return;

    let result;
    switch (toolId) {
      case 'bold':
        result = wrapSelection(el, '**', '**');
        break;
      case 'bullet':
        result = prefixLines(el, (line) => `- ${line}`);
        break;
      case 'number':
        result = prefixLines(el, (line, i) => `${i + 1}. ${line}`);
        break;
      case 'divider':
        result = insertAt(el, '\n\n---\n\n');
        break;
      default:
        return;
    }

    onChange(result.next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(result.cursor, result.cursor);
    });
  };

  return (
    <div className="inquiry-format-toolbar" role="toolbar" aria-label="Message formatting">
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          type="button"
          title={tool.hint || tool.label}
          className="inquiry-format-btn"
          onClick={() => apply(tool.id)}
        >
          <tool.icon className="h-4 w-4" />
          <span className="sr-only">{tool.label}</span>
        </button>
      ))}
      <span className="text-[11px] text-slate-400 ml-auto hidden sm:inline">
        <code className="text-amber-700">- item</code> bullets ·{' '}
        <code className="text-amber-700">1. item</code> numbered
      </span>
    </div>
  );
}

export function InquiryEmailPreview({ html, plain }) {
  const [mode, setMode] = useState('html');

  return (
    <div className="inquiry-preview">
      <div className="flex items-center gap-2 mb-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email preview</p>
        <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
          <button
            type="button"
            className={`px-2.5 py-1 ${mode === 'html' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            onClick={() => setMode('html')}
          >
            Formatted
          </button>
          <button
            type="button"
            className={`px-2.5 py-1 ${mode === 'plain' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            onClick={() => setMode('plain')}
          >
            Plain text
          </button>
        </div>
      </div>
      {mode === 'html' ? (
        <div className="inquiry-preview-html" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <pre className="inquiry-preview-plain">{plain}</pre>
      )}
    </div>
  );
}
