/**
 * Geometry shared by the chooser and its skeleton.
 *
 * The header used to be absolutely positioned over a viewport-centred grid.
 * While the grid was short enough to centre in the viewport that looked fine,
 * but as soon as the window got shorter than the content (or the cards wrapped
 * to two columns) the grid rose to its top padding and the title slid under the
 * brand. The header is now part of the flow and both live in one column, so the
 * title can never reach it, and the brand lines up with the first card instead
 * of sitting a padding width to its right.
 *
 * The column keeps the original 56rem on every screen: headings and cards stay
 * the size they have always been. Only the placement changed.
 */
export const CHOOSER_COLUMN_CLASS = "mx-auto flex w-full max-w-4xl flex-1 flex-col";

/** The top bar, in normal flow. `mt` clears the garland's 64px band. */
export const CHOOSER_HEADER_CLASS =
  "mt-12 flex items-center justify-between gap-3 py-4 sm:mt-14 sm:gap-4 sm:py-6";

/** Takes the rest of the viewport and centres the title and cards in it.
 *  `py-8` is the minimum gap under the header when the window is too short to
 *  centre and the page scrolls instead. */
export const CHOOSER_BODY_CLASS = "flex flex-1 flex-col justify-center py-8";

/** One card's slot. Rows wrap and centre themselves, so when the granted apps
 *  don't fill the last row (three apps fit a row, a fourth would hang alone on
 *  the left) the leftover card sits in the middle instead of hugging the edge.
 *  The percentages account for the 1rem gap between slots. */
export const CARD_CELL_CLASS = "flex w-full sm:w-[calc(50%-0.5rem)] lg:w-[calc((100%-2rem)/3)]";
