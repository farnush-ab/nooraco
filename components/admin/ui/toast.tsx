"use client";

import { useEffect, useState } from "react";

type Tone = "ok" | "error";
interface Item {
  id: number;
  message: string;
  tone: Tone;
}

let seq = 0;
const listeners = new Set<(item: Item) => void>();

/** پیام کوتاه پایین صفحه؛ ToastHost باید یک‌بار mount شده باشد (در AdminShell). */
export function toast(message: string, tone: Tone = "ok") {
  const item = { id: ++seq, message, tone };
  listeners.forEach((l) => l(item));
}

export function ToastHost() {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    const add = (item: Item) => {
      setItems((list) => [...list, item]);
      setTimeout(() => setItems((list) => list.filter((i) => i.id !== item.id)), item.tone === "error" ? 6000 : 3500);
    };
    listeners.add(add);
    return () => {
      listeners.delete(add);
    };
  }, []);
  return (
    <div className="adm-toasts" role="status" aria-live="polite">
      {items.map((i) => (
        <div key={i.id} className={`adm-toast ${i.tone}`}>
          {i.message}
        </div>
      ))}
    </div>
  );
}
