import { useEffect, useRef, useState } from "react";
import type { NodeAnnotation } from "../../domain/types";

const COLORS = [
  { value: "", label: "默认" },
  { value: "#2563eb", label: "蓝" },
  { value: "#16a34a", label: "绿" },
  { value: "#d97706", label: "橙" },
  { value: "#dc2626", label: "红" },
  { value: "#9333ea", label: "紫" },
];

interface AnnotationModalProps {
  title: string;
  initial: NodeAnnotation | undefined;
  onSave: (note: string, color: string) => void;
  onClose: () => void;
}

export function AnnotationModal({ title, initial, onSave, onClose }: AnnotationModalProps) {
  const [note, setNote] = useState(initial?.note ?? "");
  const [color, setColor] = useState(initial?.color ?? "");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const submit = () => {
    onSave(note.trim(), color);
    onClose();
  };

  return (
    <div className="ctf-modal-backdrop" onClick={onClose}>
      <div className="ctf-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ctf-modal-header">
          <span className="ctf-modal-title" title={title}>
            批注：{title}
          </span>
          <button type="button" className="ctf-icon-btn" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </div>

        <div className="ctf-color-row">
          <span className="ctf-label">标记颜色：</span>
          {COLORS.map((c) => (
            <button
              key={c.value || "none"}
              type="button"
              className={`ctf-color-dot ${color === c.value ? "is-selected" : ""}`}
              style={c.value ? { backgroundColor: c.value } : undefined}
              title={c.label}
              onClick={() => setColor(c.value)}
            >
              {!c.value && "×"}
            </button>
          ))}
        </div>

        <textarea
          ref={textareaRef}
          className="ctf-textarea"
          rows={5}
          placeholder="写下你对这个分类或文献的批注、阅读思路、归类原因...（Ctrl+Enter 保存）"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              submit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            }
          }}
        />

        <div className="ctf-modal-footer">
          {(initial?.note || initial?.color) && (
            <button
              type="button"
              className="ctf-btn ctf-btn-danger"
              onClick={() => {
                onSave("", "");
                onClose();
              }}
            >
              清除批注
            </button>
          )}
          <div className="ctf-spacer" />
          <button type="button" className="ctf-btn" onClick={onClose}>
            取消
          </button>
          <button type="button" className="ctf-btn ctf-btn-primary" onClick={submit}>
            保存并同步笔记
          </button>
        </div>
      </div>
    </div>
  );
}
