# VerumVine website – verumvine.co.za

Static website hosted free on GitHub Pages. Forms go to the `site-form`
function in the VerumVine Supabase project (no extra server needed).

## Edit the site
- Text and layout: `index.html` (and `delete-account.html`).
- Colours and styles: `src/input.css` and `tailwind.config.js`.
- Privacy and Terms pages are made from the app's text. After changing
  `src/legal/privacy.ts` or `terms.ts` in the app, run:
  `python3 tools/build_legal.py C:/verumvine/verumvine` (needs `pip install markdown`).
- Push to `main` – GitHub builds and publishes the site in about a minute.

## Preview on your computer
    npm install
    npm run watch        # keeps the stylesheet up to date
    npx serve .          # then open the address it shows
