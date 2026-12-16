import { useRef, useSyncExternalStore, type HTMLAttributes, type TouchEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { isBodyScrollLocked } from '../components/BottomSheetModal';
import { detectAxis, MAIN_ROUTES, swipeTarget, type MainRoute } from '../utils/swipe';

// Bordas da tela: é onde o próprio celular usa o gesto de voltar
const EDGE_PX = 24;
const FIELDS = 'input, textarea, select, [contenteditable="true"]';

interface Gesture {
  x: number;
  y: number;
  scrollY: number;
  time: number;
  horizontal: boolean;
}

const subscribeZoom = (onChange: () => void) => {
  window.visualViewport?.addEventListener('resize', onChange);
  return () => window.visualViewport?.removeEventListener('resize', onChange);
};
const isZoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

function isInsideCarousel(target: Element, container: Element): boolean {
  for (let el: Element | null = target; el && el !== container; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) {
      return true;
    }
  }
  return false;
}

// Modal/menu aberto, ou área que reserva o gesto para si (ex.: card sendo reordenado)
const isBlocked = (target: Element) => isBodyScrollLocked() || !!target.closest('[data-no-swipe]');

/**
 * Arrastar para o lado alterna entre as abas do menu inferior. Devolve as props do <main>.
 * Um gesto recusado no meio fica recusado até o dedo sair da tela.
 */
export function useSwipeNavigation(): HTMLAttributes<HTMLElement> {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const zoomed = useSyncExternalStore(subscribeZoom, isZoomed);
  const gestureRef = useRef<Gesture | null>(null);

  // Com zoom, arrastar para o lado serve para ver o resto da página
  if (zoomed || !MAIN_ROUTES.includes(pathname as MainRoute)) return {};

  return {
    // A rolagem vertical e o zoom continuam com o navegador; o gesto lateral fica com o app
    className: 'touch-pan-y touch-pinch-zoom',

    onTouchStart: (e: TouchEvent<HTMLElement>) => {
      const target = e.target as Element;
      const { clientX: x, clientY: y } = e.touches[0];
      const allowed =
        e.touches.length === 1 &&
        x >= EDGE_PX &&
        x <= window.innerWidth - EDGE_PX &&
        !isBlocked(target) &&
        !target.closest(FIELDS) &&
        !isInsideCarousel(target, e.currentTarget);
      gestureRef.current = allowed
        ? { x, y, scrollY: window.scrollY, time: e.timeStamp, horizontal: false }
        : null;
    },

    onTouchMove: (e: TouchEvent<HTMLElement>) => {
      const gesture = gestureRef.current;
      if (!gesture) return;
      // Conferido a cada movimento: a reordenação começa depois do toque (segurar o card)
      if (e.touches.length !== 1 || isBlocked(e.target as Element)) {
        gestureRef.current = null;
        return;
      }
      if (gesture.horizontal) return;
      const axis = detectAxis(e.touches[0].clientX - gesture.x, e.touches[0].clientY - gesture.y);
      if (axis === 'vertical') gestureRef.current = null;
      else gesture.horizontal = axis === 'horizontal';
    },

    onTouchEnd: (e: TouchEvent<HTMLElement>) => {
      const gesture = gestureRef.current;
      gestureRef.current = null;
      if (!gesture?.horizontal) return;
      if (Math.abs(window.scrollY - gesture.scrollY) > 4 || window.getSelection()?.toString()) return;

      const { clientX, clientY } = e.changedTouches[0];
      const route = swipeTarget(
        pathname,
        clientX - gesture.x,
        clientY - gesture.y,
        e.timeStamp - gesture.time
      );
      if (route) navigate(route);
    },

    onTouchCancel: () => {
      gestureRef.current = null;
    },
  };
}
