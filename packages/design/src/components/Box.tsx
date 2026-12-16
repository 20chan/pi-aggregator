import type React from 'react';
import { cn } from '../utils';

export function Box({ children }: Box.Props) {
  return <div className="py-2 min-w-0 overflow-x-auto">{children}</div>;
}

export namespace Box {
  export interface Props {
    children: React.ReactNode;
  }

  export function Header({
    title,
    uppercase,
    className,
  }: {
    title: React.ReactNode;
    uppercase?: boolean;
    className?: string;
  }) {
    return (
      <div
        className={cn(
          `text-xs font-bold text-muted mb-1.5 ${uppercase ? 'uppercase' : ''}`,
          className,
        )}
      >
        {title}
      </div>
    );
  }
}
