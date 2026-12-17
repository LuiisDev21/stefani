import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { LyricLine } from "./LyricLine";
import type { Line } from "../../lib/types";

const wordLine: Line = {
  id: "l1",
  index: 0,
  text: "Take it slowly",
  startMs: 10000,
  endMs: 12000,
  words: [
    { text: "Take", startMs: 10000, endMs: 10600 },
    { text: "it", startMs: 10600, endMs: 11000 },
    { text: "slowly,", startMs: 11000, endMs: 12000 },
  ],
  annotation: {
    lineId: "l1",
    accent: "en-US",
    ipa: "/teɪk ɪt ˈsloʊli/",
    spanishApprox: "téik it slóuli",
    translation: "Tómatelo con calma",
    notes: [{ type: "stress", text: "El acento cae en la primera silaba." }],
    model: "test",
    source: "ai",
  },
};

function renderLine(overrides: Partial<ComponentProps<typeof LyricLine>> = {}) {
  const onSeek = vi.fn();
  const utils = render(
    <ul>
      <LyricLine
        line={wordLine}
        active
        past={false}
        timeMs={11000}
        showIPA
        showTranslation
        onSeek={onSeek}
        {...overrides}
      />
    </ul>,
  );
  return { onSeek, ...utils };
}

describe("LyricLine", () => {
  it("renders each word once, without duplicated karaoke text", () => {
    renderLine();
    expect(screen.getAllByText("Take")).toHaveLength(1);
    expect(screen.getByText("slowly,")).toBeInTheDocument();
  });

  it("shows the Spanish reading and the translation for the active line", () => {
    renderLine();
    // The IPA transcription was removed: only the reading in Spanish is shown.
    expect(screen.queryByText("/teɪk ɪt ˈsloʊli/")).not.toBeInTheDocument();
    expect(screen.getByText("téik it slóuli")).toBeInTheDocument();
    expect(screen.getByText("Tómatelo con calma")).toBeInTheDocument();
    expect(screen.getByText("El acento cae en la primera silaba.")).toBeInTheDocument();
  });

  it("hides study data when the toggles are off", () => {
    renderLine({ showIPA: false, showTranslation: false });
    expect(screen.queryByText("téik it slóuli")).not.toBeInTheDocument();
    expect(screen.queryByText("Tómatelo con calma")).not.toBeInTheDocument();
  });

  it("renders the machine translation when the AI annotation has none", () => {
    const line: Line = { ...wordLine, annotation: null };
    renderLine({ line, translation: "Tómalo con calma" });
    expect(screen.getByText("Tómalo con calma")).toBeInTheDocument();
  });

  it("hides the machine translation when showTranslation is off", () => {
    const line: Line = { ...wordLine, annotation: null };
    renderLine({ line, translation: "Tómalo con calma", showTranslation: false });
    expect(screen.queryByText("Tómalo con calma")).not.toBeInTheDocument();
  });

  it("prefers the AI translation over the machine one when both exist", () => {
    renderLine({ translation: "Otra traducción" });
    expect(screen.getByText("Tómatelo con calma")).toBeInTheDocument();
    expect(screen.queryByText("Otra traducción")).not.toBeInTheDocument();
  });



  it("seeks to the line start when the line body is clicked", async () => {
    const { onSeek } = renderLine({ active: false, timeMs: 0 });
    await userEvent.click(screen.getByLabelText("Ir a: Take it slowly"));
    expect(onSeek).toHaveBeenCalledWith(10000);
  });

  it("does not show study data on inactive lines", () => {
    renderLine({ active: false, timeMs: 0 });
    expect(screen.queryByText("/teɪk ɪt ˈsloʊli/")).not.toBeInTheDocument();
  });

  it("sweeps the active word with a soft edge and a glow", () => {
    const line: Line = {
      id: "l1",
      index: 0,
      startMs: 1000,
      endMs: 2000,
      text: "hola mundo",
      words: [
        { text: "hola", startMs: 1000, endMs: 1500 },
        { text: "mundo", startMs: 1500, endMs: 2000 },
      ],
      annotation: null,
    };
    const { container } = renderLine({
      line,
      active: true,
      past: false,
      timeMs: 1250,
      showIPA: false,
      showTranslation: false,
    });
    const words = Array.from(container.querySelectorAll("[data-word]"));
    expect(words).toHaveLength(2);
    expect(words[0].getAttribute("data-word")).toBe("hola");
    expect(words[0].getAttribute("data-sweep")).toBe("on");
    expect(words[0].className).toContain("lyric-word");
    expect(words[0]).toHaveAttribute("data-halo");
    expect(words[1]).not.toHaveAttribute("data-halo");
    const style = words[0].getAttribute("style") ?? "";
    expect(style).toContain("--sweep-edge: 40.00%");
    expect(style).toContain("--lyric-glow: 1.000");
    expect(style).not.toContain("255,192,0");
    const text = container.querySelector("[data-line-scale]");
    expect(text?.getAttribute("data-line-scale")).toBe("1");
    expect(text?.className).toContain("scale-100");
  });

  it("keeps an inactive line at 0.95 scale, ready to grow into the active one", () => {
    const { container } = renderLine({ active: false, timeMs: 0, showIPA: false, showTranslation: false });
    const text = container.querySelector("[data-line-scale]");
    expect(text?.getAttribute("data-line-scale")).toBe("0.95");
    expect(text?.className).toContain("scale-95");
  });

  it("renders static text without the karaoke gradient or scale when animation is off", () => {
    const { container } = renderLine({
      timeMs: 10300,
      lyricAnimate: false,
      showIPA: false,
      showTranslation: false,
    });
    const active = container.querySelector('[data-word="Take"]');
    const style = active?.getAttribute("style") ?? "";
    expect(active?.getAttribute("data-sweep")).toBe("off");
    expect(style).not.toContain("--lyric-glow");
    const text = container.querySelector("[data-line-scale]");
    expect(text?.getAttribute("data-line-scale")).toBe("1");
    expect(text?.className).not.toContain("scale-95");
    expect(text?.className).not.toContain("scale-100");
    expect(text?.className).not.toContain("transition-[color,transform]");
  });

  it("keeps the sweep overlay but drops the glow when lyricGlow is off", () => {
    const { container } = renderLine({
      line: wordLine,
      timeMs: 10300,
      lyricGlow: false,
      showIPA: false,
      showTranslation: false,
    });
    const active = container.querySelector('[data-word="Take"]');
    const style = active?.getAttribute("style") ?? "";
    expect(active?.getAttribute("data-sweep")).toBe("on");
    expect(style).toContain("--sweep-edge");
    expect(active).not.toHaveAttribute("data-halo");
    expect(style).not.toContain("--lyric-glow");
  });

  it("scales the text span with calc when lyricScale is not 100", () => {
    const { container } = renderLine({
      timeMs: 10300,
      lyricScale: 110,
      showIPA: false,
      showTranslation: false,
    });
    const text = container.querySelector("[data-line-scale]");
    const style = text?.getAttribute("style") ?? "";
    expect(style).toContain("calc(");
    // jsdom folds calc(21px * 1.1) into calc(23.1px); the scaling still shows.
    expect(style).toContain("23.1px");
  });

  it("softens lines further from the active one", () => {
    const line: Line = { id: "l1", index: 0, startMs: 0, endMs: 1000, text: "lejos", words: [], annotation: null };
    const { container, rerender } = renderLine({
      line,
      active: false,
      past: false,
      distance: 2,
      timeMs: 0,
      showIPA: false,
      showTranslation: false,
    });
    const li = container.querySelector("li")!;
    expect(li.className).toContain("blur-[1.5px]");
    expect(li.className).toContain("opacity-45");

    rerender(
      <ul>
        <LyricLine
          line={line}
          active={false}
          past={false}
          distance={1}
          showIPA={false}
          showTranslation={false}
          onSeek={() => {}}
        />
      </ul>,
    );
    expect(li.className).toContain("blur-[0.7px]");
    expect(li.className).toContain("opacity-70");

    rerender(
      <ul>
        <LyricLine
          line={line}
          active={false}
          past={false}
          distance={3}
          showIPA={false}
          showTranslation={false}
          onSeek={() => {}}
        />
      </ul>,
    );
    expect(li.className).not.toContain("blur-[");
    expect(li.className).toContain("opacity-35");

    rerender(
      <ul>
        <LyricLine
          line={line}
          active
          past={false}
          distance={0}
          showIPA={false}
          showTranslation={false}
          onSeek={() => {}}
        />
      </ul>,
    );
    expect(li.className).not.toContain("blur-[");
  });

  it("sweeps proportional word timings when the line has no word data", () => {
    const plain: Line = {
      id: "l0",
      index: 0,
      text: "hola mundo",
      startMs: 1000,
      endMs: 3000,
      words: [],
      annotation: null,
    };
    const { container } = renderLine({
      line: plain,
      active: true,
      timeMs: 1500,
      showIPA: false,
      showTranslation: false,
    });
    const words = Array.from(container.querySelectorAll("[data-word]"));
    expect(words.map((node) => node.getAttribute("data-word"))).toEqual(["hola", "mundo"]);
    expect(words[0].getAttribute("data-sweep")).toBe("on");
    const style = words[0].getAttribute("style") ?? "";
    expect(style).toContain("--sweep-edge: 46.25%");
    expect(style).toContain("--lyric-glow: 1.000");
  });

  it("moves the sweep from 0% to 50% to 100% across a word", () => {
    const line: Line = {
      id: "l0",
      index: 0,
      text: "hola",
      startMs: 1000,
      endMs: 2000,
      words: [{ text: "hola", startMs: 1000, endMs: 2000 }],
      annotation: null,
    };
    const at = (timeMs: number) => {
      const { container, unmount } = renderLine({
        line,
        active: true,
        timeMs,
        showIPA: false,
        showTranslation: false,
      });
      const style = container.querySelector('[data-word="hola"]')?.getAttribute("style") ?? "";
      unmount();
      return style;
    };
    expect(at(1000)).toContain("--sweep-edge: -10.00%");
    expect(at(1500)).toContain("--sweep-edge: 40.00%");
    expect(at(2000)).toContain("--sweep-edge: 90.00%");
  });

  it("keeps emphasis and rest colours in CSS variables instead of amber", () => {
    const { container } = renderLine({
      timeMs: 10300,
      showIPA: false,
      showTranslation: false,
    });
    const word = container.querySelector('[data-word="Take"]');
    const style = word?.getAttribute("style") ?? "";
    expect(word?.className).toContain("lyric-word");
    expect(style).not.toContain("#ffc000");
    expect(style).not.toContain("255,192,0");
  });

  it("highlights the active word without a sweep when animation is off", () => {
    const { container } = renderLine({
      timeMs: 10800,
      lyricAnimate: false,
      showIPA: false,
      showTranslation: false,
    });
    const words = Array.from(container.querySelectorAll("[data-word]"));
    const active = words.find((node) => node.getAttribute("data-active-word") === "true");
    expect(active?.getAttribute("data-word")).toBe("it");
    expect(active?.getAttribute("data-sweep")).toBe("off");
    const activeStyle = active?.getAttribute("style") ?? "";
    expect(activeStyle).toContain("color: var(--lyric-emphasis");
    expect(active?.className).toContain("lyric-word");
    const rest = words.find((node) => node.getAttribute("data-word") === "Take");
    expect(rest?.getAttribute("style") ?? "").not.toContain("color:");
    expect(rest?.className).toContain("lyric-word");
  });

  it("applies the weight and the combined lyric and translation scales", () => {
    const { container } = renderLine({
      lyricWeight: 700,
      lyricScale: 110,
      translationScale: 120,
      showIPA: false,
      showTranslation: true,
    });
    const text = container.querySelector("[data-line-scale]") as HTMLElement;
    expect(text.style.fontWeight).toBe("700");
    const translation = screen.getByText("Tómatelo con calma") as HTMLElement;
    // 14px * 1.1 * 1.2 = 18.48px
    expect(translation.style.fontSize).toBe("18.48px");
  });
});
