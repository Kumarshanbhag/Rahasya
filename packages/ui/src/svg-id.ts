import { useId } from 'react';

/**
 * Gradient ids unique to one component instance: `id('glow')` and `url(#${id('glow')})`. On the web, url(#name)
 * finds the first element with that id in the whole page, and the router keeps earlier screens mounted but hidden;
 * a shared name would point the visible screen at a hidden screen's gradient, which never paints.
 */
export function useSvgIds() {
  const prefix = useId().replace(/[^\w-]/g, '');
  return (name: string) => `${name}-${prefix}`;
}
