// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

/** Everything that folds opens and closes with a smooth height: questions, menus and drawers. People who ask for less motion get none. */
export function foldOut(): (box: HTMLDetailsElement, open: boolean) => void {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const moving = new Map<Element, { move: Animation; open: boolean }>();
  const fold = (box: HTMLDetailsElement, open: boolean): void => {
    if (calm.matches) { box.open = open; return; }
    const drawer = box.querySelector<HTMLElement>("[data-drawer]");
    const inside = drawer ?? box;
    // A question keeps its first line when it is closed; a drawer keeps nothing.
    const closed = drawer === null ? box.querySelector("summary")!.offsetHeight + box.offsetHeight - box.clientHeight : 0;
    const from = box.open ? inside.offsetHeight : closed;
    moving.get(box)?.move.cancel();
    box.open = true;
    const move = inside.animate({ height: [`${from}px`, `${open ? inside.offsetHeight : closed}px`], overflow: ["hidden", "hidden"] }, { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    moving.set(box, { move, open });
    move.onfinish = () => { moving.delete(box); box.open = open; };
  };
  document.addEventListener("click", (e) => {
    const box = (e.target as Element).closest("summary")?.parentElement;
    if (!(box instanceof HTMLDetailsElement) || !box.matches("[data-fold], [data-menu]")) return;
    e.preventDefault();
    fold(box, !(moving.get(box)?.open ?? box.open));
  });
  return fold;
}
