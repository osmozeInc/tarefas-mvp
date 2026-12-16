import React, { useEffect, useRef, useState } from 'react';

let bodyLockCount = 0;
let savedScrollY = 0;

/** Há algum modal ou menu aberto: todos travam a rolagem por useLockBodyScroll. */
export const isBodyScrollLocked = () => bodyLockCount > 0;

export function useLockBodyScroll(active: boolean) {
  useEffect(() => {
    if (!active) return;

    if (bodyLockCount === 0) {
      savedScrollY = window.scrollY;
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      document.body.style.position = 'fixed';
      document.body.style.top = `-${savedScrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';
    }
    bodyLockCount += 1;

    return () => {
      bodyLockCount = Math.max(0, bodyLockCount - 1);
      if (bodyLockCount === 0) {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.width = '';
        window.scrollTo(0, savedScrollY);
      }
    };
  }, [active]);
}

interface BottomSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  asForm?: boolean;
  onSubmit?: (e: React.FormEvent) => void;
}

function hasScrolledAncestor(target: EventTarget | null, stopAt: HTMLElement | null): boolean {
  let el = target as HTMLElement | null;
  while (el && el !== stopAt) {
    if (el.scrollTop > 0) return true;
    el = el.parentElement;
  }
  return false;
}

export const BottomSheetModal: React.FC<BottomSheetModalProps> = ({
  isOpen,
  onClose,
  children,
  className = '',
  asForm = false,
  onSubmit,
}) => {
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const sheetRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useLockBodyScroll(isOpen);

  useEffect(() => {
    if (!isOpen) {
      setDragY(0);
      setIsDragging(false);
    }
  }, [isOpen]);

  // Gesto de toque (iPhone / Android) com listener não-passivo para impedir bounce do iOS
  useEffect(() => {
    if (!isOpen) return;
    const el = sheetRef.current;
    if (!el) return;

    let startY = 0;
    let startX = 0;
    let currentOffset = 0;
    let mode: 'none' | 'vertical' | 'ignore' = 'none';

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'SELECT') {
        mode = 'ignore';
        return;
      }

      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      currentOffset = 0;
      mode = hasScrolledAncestor(target, el) ? 'ignore' : 'none';
    };

    const onTouchMove = (e: TouchEvent) => {
      if (mode === 'ignore' || e.touches.length !== 1) return;

      const dy = e.touches[0].clientY - startY;
      const dx = e.touches[0].clientX - startX;

      if (mode === 'none') {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;

        if (Math.abs(dx) > Math.abs(dy)) {
          mode = 'ignore';
          return;
        }

        if (dy > 6 && !hasScrolledAncestor(e.target, el)) {
          mode = 'vertical';
          setIsDragging(true);
        } else {
          mode = 'ignore';
          return;
        }
      }

      if (mode === 'vertical') {
        e.preventDefault();
        currentOffset = Math.max(0, dy);
        setDragY(currentOffset);
      }
    };

    const onTouchEnd = () => {
      if (mode === 'vertical') {
        setIsDragging(false);
        if (currentOffset > 95) {
          setDragY(0);
          onCloseRef.current();
        } else {
          setDragY(0);
        }
      }
      mode = 'none';
      currentOffset = 0;
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [isOpen]);

  // Suporte para arrastar pela barrinha superior com o mouse no PC
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    let currentOffset = 0;
    setIsDragging(true);

    const onMouseMove = (moveEv: MouseEvent) => {
      currentOffset = Math.max(0, moveEv.clientY - startY);
      setDragY(currentOffset);
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      setIsDragging(false);
      if (currentOffset > 95) {
        setDragY(0);
        onCloseRef.current();
      } else {
        setDragY(0);
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  if (!isOpen) return null;

  const sheetClasses = `w-full max-w-md overflow-x-hidden overscroll-contain touch-pan-y rounded-t-3xl bg-white shadow-2xl ${
    isDragging ? '' : 'transition-transform duration-200 ease-out'
  } ${className}`;

  const sheetStyle = dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined;

  const dragHandle = (
    <div
      onMouseDown={handleMouseDown}
      className="flex w-full shrink-0 cursor-grab items-center justify-center pb-2 pt-1 touch-none active:cursor-grabbing"
      title="Arraste para baixo para fechar"
    >
      <div className="h-1.5 w-10 rounded-full bg-slate-300" />
    </div>
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-black/50 backdrop-blur-xs"
    >
      {asForm ? (
        <form
          ref={(node) => {
            sheetRef.current = node;
          }}
          onClick={(e) => e.stopPropagation()}
          onSubmit={onSubmit}
          style={sheetStyle}
          className={sheetClasses}
        >
          {dragHandle}
          {children}
        </form>
      ) : (
        <div
          ref={(node) => {
            sheetRef.current = node;
          }}
          onClick={(e) => e.stopPropagation()}
          style={sheetStyle}
          className={sheetClasses}
        >
          {dragHandle}
          {children}
        </div>
      )}
    </div>
  );
};