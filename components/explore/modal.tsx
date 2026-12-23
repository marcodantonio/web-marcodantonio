"use client";

import { type ReactNode, useEffect, useRef } from "react";

type ModalProps = { title: string; children: ReactNode; onClose: () => void };

/** A dialog that is open as long as it is on the page. */
export default function Modal({ title, children, onClose }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;

    dialog?.showModal();

    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={ref} data-part="result" aria-labelledby="result-title" onCancel={onClose}>
      <h2 id="result-title">{title}</h2>
      {children}
    </dialog>
  );
}
