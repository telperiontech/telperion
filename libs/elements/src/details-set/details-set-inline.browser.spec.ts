import "./details-set-element";

/** Layout and native toggling, which jsdom has not */
describe('<tp-details-set orientation="inline"> in a browser', () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  async function render(style = "width: 400px") {
    document.body.innerHTML = `
      <tp-details-set orientation="inline" min-open-items="1" max-open-items="1" style="${style}; font: 16px/20px monospace; --tp-details-set-transition-duration: 0s">
        <details open><summary style="list-style: none">A</summary>First panel text</details>
        <details><summary style="list-style: none">B</summary>Second panel text</details>
      </tp-details-set>`;
    const set = document.body.querySelector("tp-details-set")!;
    await set.updateComplete;
    const [a, b] = Array.from(set.querySelectorAll("details"));
    const settle = () => new Promise((resolve) => setTimeout(resolve, 100));
    await settle();

    return { set, a, b, settle, box: (element: Element) => element.getBoundingClientRect(), summary: (d: Element) => d.querySelector("summary")! };
  }

  /** The box of a panel's text, wherever the engine puts it */
  const text = (details: Element) => {
    const range = document.createRange();
    range.selectNodeContents(details.lastChild!);

    return range.getBoundingClientRect();
  };

  it("puts the content next to its summary, in one line", async () => {
    const { set, a, b, box, summary } = await render();

    expect(box(set).height).toBeCloseTo(20, 0);
    expect(text(a).left).toBeGreaterThanOrEqual(box(summary(a)).right - 1);
    expect(box(b).right).toBeCloseTo(box(set).right, 0);
    expect(box(b).width).toBeCloseTo(box(summary(b)).width, 0);
  });

  it("opens the other panel on a click and keeps the last one open", async () => {
    const { set, a, b, box, summary, settle } = await render();

    summary(b).click();
    await settle();
    expect([a.open, b.open]).toEqual([false, true]);
    expect(box(a).width).toBeCloseTo(box(summary(a)).width, 0);
    expect(box(b).right).toBeCloseTo(box(set).right, 0);
    expect(box(set).height).toBeCloseTo(20, 0);

    summary(b).click();
    await settle();
    expect([a.open, b.open]).toEqual([false, true]);
  });

  it("wraps content that is longer than the space it has", async () => {
    const { set, box, a } = await render("width: 100px");

    expect(box(set).height).toBeGreaterThan(20);
    expect(text(a).right).toBeLessThanOrEqual(box(set).right + 1);
  });

  it("does not grow while a panel opens", async () => {
    const { set, b, box, summary } = await render();
    set.style.setProperty("--tp-details-set-transition-duration", "0.2s");
    const heights: number[] = [];
    summary(b).click();

    for (const end = performance.now() + 300; performance.now() < end;) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      heights.push(box(set).height);
    }

    expect(Math.max(...heights)).toBeCloseTo(20, 0);
  });
});
