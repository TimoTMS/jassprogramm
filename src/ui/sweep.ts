/**
 * Zieht den fertigen Stich zum Stapel des Gewinners. `lift` merkt sich die Karten vor dem Neuzeichnen,
 * die zurückgegebene Funktion lässt Kopien davon zum neuen Stapel fliegen.
 */
export function lift(app: HTMLElement, winner: number, ms: number): () => void {
  const cards = [...app.querySelectorAll<HTMLElement>('.played')].map((el) => ({ el, from: el.getBoundingClientRect(), wins: el.classList.contains('wins') }));
  return () => {
    const pile = app.querySelector<HTMLElement>(`[data-pile="${winner}"]`);
    const top = pile?.lastElementChild;
    if (!pile || !top || cards.length === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = pile.getBoundingClientRect();
    const meet = (cards.find((c) => c.wins) ?? cards[0]).from;
    const turn = to.width > to.height ? 90 : 0;
    const scale = Math.min(to.width, to.height) / meet.width;
    const move = (from: DOMRect, target: DOMRect) =>
      `translate(${target.x + target.width / 2 - from.x - from.width / 2}px, ${target.y + target.height / 2 - from.y - from.height / 2}px)`;
    // Der Stapel wächst erst, wenn die Karten dort ankommen.
    top.animate({ opacity: [0, 0] }, ms);
    for (const { el, from } of cards) {
      const card = document.createElement('div');
      card.className = 'flying';
      card.style.cssText = `left:${from.x}px;top:${from.y}px;width:${from.width}px;height:${from.height}px`;
      const back = Object.assign(document.createElement('div'), { className: 'back' });
      card.append(el.querySelector('.face')!, back);
      document.body.append(card);
      back.animate({ opacity: [0, 0, 1, 1], offset: [0, 0.4, 0.5, 1] }, ms);
      card.animate([
        { transform: 'none' },
        { transform: move(from, meet), offset: 0.4, easing: 'ease-in-out' },
        { transform: `${move(from, to)} rotate(${turn}deg) scale(${scale})` },
      ], { duration: ms, easing: 'ease-out' }).finished.then(() => card.remove(), () => card.remove());
    }
  };
}
