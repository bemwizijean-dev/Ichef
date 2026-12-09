# Ichef: deploy it as a real website for $0

Files:
- `index.html`: the whole app (what people see)
- `logo.svg`: the logo / site icon
- `functions/api/ai.js`: a small server function that calls the AI. Your API key lives only here.

## 1. Get a free AI key
1. Go to https://aistudio.google.com and sign in with a Google account.
2. Choose **Get API key** and create one. **Do not turn on billing.** On the free tier, Google stops answering when the quota runs out instead of charging you.
3. Check which models are free right now. The code uses `gemini-2.5-flash` by default. If that name is retired or not free, pick a current free model in AI Studio and set it as `GEMINI_MODEL` (step 3).

## 2. Put the project on GitHub
1. Create a free account at https://github.com and make a new repository called `ichef`.
2. Use **Add file → Upload files** and drag in `index.html`, `logo.svg` and the `functions` folder (keep the folder structure: `functions/api/ai.js`).

## 3. Host it on Cloudflare Pages (free)
1. Create a free account at https://dash.cloudflare.com.
2. **Workers & Pages → Create → Pages → Connect to Git**, then pick your `ichef` repository.
3. Framework preset: **None**. Build command: leave empty. Output directory: leave empty (or `/`). Deploy.
4. Open the project's **Settings → Variables and Secrets** and add:
   - `GEMINI_API_KEY` = your key (set the type to **Secret**)
   - `GEMINI_MODEL` = a model name (optional)
5. Redeploy once so the variables take effect. Your site is live at `something.pages.dev`.

## 4. Test it
Add a few ingredients and tap Find recipes. Then try a photo. If you see "Something went wrong," check that the key is set, and look at **Functions → Logs** in Cloudflare.

## Test on your own PC first (optional)
Create a file named `.dev.vars` next to `index.html` containing `GEMINI_API_KEY=your-key`, then run `npx wrangler pages dev .` and open the address it prints.

## Things to know
- **Privacy:** photos are sent to Google to be read and are not stored by your site. Free-tier terms can allow Google to use inputs to improve its products, so check the current Gemini API terms. If privacy matters (it should, for photos of kitchens), consider the paid tier later, or run a local model on your own PC.
- **Limits:** the free quota is shared by all visitors. If the site gets popular, it will start saying "That's a lot of searches." That's the signal to add paid usage, ads-free premium features, or partner funding.
- **Abuse protection:** the server builds the prompts itself, only accepts requests from your own site, and rate-limits each visitor (best-effort). Keep the key secret and never put it in `index.html`.
- **Swapping the AI:** only `functions/api/ai.js` talks to the AI provider. To use another provider (or a model on your own PC through Ollama and a Cloudflare Tunnel), change that one file.
- **Custom domain:** Pages lets you attach a domain you own for free, though the domain itself costs money.
- **Allergies:** keep the on-screen notice. The app gives AI-made suggestions, not safety guarantees.
