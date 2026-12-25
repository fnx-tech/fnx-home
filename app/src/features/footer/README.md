# footer

`FooterStrip`: the thin strip at the bottom of the page.

- Built from Fenix's `AppShellFooter` (the row) and `Copyrights` (the credit). The app sets no colours or shapes.
- Start side: "© 2026 Fenix Technology", linked to the Fenix Technology website. `Copyrights` is used in its short form with the "Developed By" lead-in emptied, so the line reads as the plan asks. The company name comes from Fenix's own English and Arabic labels.
- Next to the copyright, a link to `/about` (word `about.open`, from the About page's own words).
- End side: the line "We care, so you can create" (word `footer.tagline`).
- Props: `t`, `language`, and `companyUrl`. `HomePage` passes `COMPANY_URL` (https://fnx.codes, decided); the link opens in a new tab with `rel="noopener noreferrer"` (Fenix `Copyrights` does both). Without `companyUrl` no link is drawn.
- While a listed motionbgs.com video is the active background (`videoCreditPage`, read through `useBackground`), a muted line "Background video: motionbgs.com" (`footer.videocredit`) sits between the copyright and the tagline; the link goes to that video's page in a new tab (`rel="noopener"`). Hidden for any other background, including the visitor's own videos.
- Words are not kept here: the page owner adds `footer.tagline` to `app/src/words/*`.
- Test: `npx vitest run src/features/footer`.
