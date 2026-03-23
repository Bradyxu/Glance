import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

export default function FloatingPanel({ children }: Props) {
  return (
    <div
      className="fixed inset-0 flex flex-col bg-[#1E1E2E] overflow-hidden"
    >
      {children}
    </div>
  );
}
