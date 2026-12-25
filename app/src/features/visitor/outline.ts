/**
 * The outline around the headline written straight on the sky: Fenix Heading's own stroke token set to the page's background
 * token, painted under the fill so only its outer half shows. The background token is always the opposite tone of the
 * text token, inside OnBackdrop's dark theme too, so dark text gets a light outline and light text a dark one. A stroke
 * follows the joined outline of an Arabic word, which a ring of offset shadows would not. It takes the place of
 * OnBackdrop's soft halo on these words (`text-shadow: none`): both together blur the letters' edges.
 * Only for large text: at reading size the stroke fills the counters of the letters, so small text keeps OnBackdrop's halo alone.
 */
export const OUTLINE =
  '[--page-titles-stroke:calc(var(--spacing)*0.75)_rgb(var(--background))] [-webkit-text-stroke:var(--page-titles-stroke)] [paint-order:stroke_fill] [text-shadow:none]';
