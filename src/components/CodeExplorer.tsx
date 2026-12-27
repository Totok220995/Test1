import { useMemo, useState } from 'react';
import { Check, Copy, FileCode2 } from 'lucide-react';
import { PROJECT_FILES, type ProjectFile } from '../data/androidProject';

const GROUPS: ProjectFile['group'][] = [
  'GitHub Actions',
  'Gradle & Manifest',
  'Data & Konektivitas',
  'Engine 3D OpenGL ES',
  'UI Jetpack Compose',
];

export function CodeExplorer() {
  const [selectedPath, setSelectedPath] = useState(PROJECT_FILES[0].path);
  const [copied, setCopied] = useState(false);

  const selected = useMemo(
    () => PROJECT_FILES.find((f) => f.path === selectedPath) ?? PROJECT_FILES[0],
    [selectedPath]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selected.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] border border-slate-200 bg-white rounded-xl overflow-hidden">
      <aside className="border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/70 max-h-[600px] overflow-y-auto p-3">
        {GROUPS.map((group) => {
          const items = PROJECT_FILES.filter((f) => f.group === group);
          return (
            <div key={group} className="mb-4 last:mb-0">
              <div className="px-2 py-1 text-xs font-semibold text-slate-500">{group}</div>
              <div className="mt-1 space-y-0.5">
                {items.map((file) => {
                  const active = file.path === selected.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 text-left rounded-lg text-xs transition-colors ${
                        active
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      <span className="truncate">{file.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </aside>

      <div className="flex flex-col min-w-0">
        <div className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-slate-200 bg-white">
          <div className="min-w-0">
            <div className="font-mono-code text-xs font-medium text-slate-900 truncate">
              {selected.path}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{selected.summary}</p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Disalin' : 'Salin kode'}
          </button>
        </div>

        <pre className="font-mono-code text-xs leading-relaxed text-slate-800 bg-slate-50/70 p-5 overflow-auto max-h-[540px] tabular-nums">
          <code>{selected.content}</code>
        </pre>
      </div>
    </div>
  );
}
