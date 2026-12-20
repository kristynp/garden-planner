// Where the browser checks save files. test-results/ is Playwright's output folder (see
// playwright.config.ts), cleared at the start of each run; CI uploads the screenshots.

/** Full-page screenshots, one per page, view and width, e.g. seeded-notes-320.png. */
export const SCREENSHOT_DIR = 'test-results/screenshots'
