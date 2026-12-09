// Ichef AI endpoint (Cloudflare Pages Function). Runs on the server, so the API key never reaches the browser.
// Required secret: GEMINI_API_KEY    Optional: GEMINI_MODEL (a current free-tier model name from Google AI Studio)

const DIETS = ["vegetarian", "vegan", "gluten-free", "dairy-free", "nut-free", "under 30 minutes", "budget-friendly"];
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Best-effort per-visitor limit (resets when the worker restarts). Your Google free-tier quota is the hard cap.
const hits = new Map();
function limited(ip, max = 12, windowMs = 60000) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) { hits.set(ip, recent); return true; }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}

const PHOTO_PROMPT =
  "List the food ingredients you can clearly see in this photo. Return ONLY a JSON array of short lowercase ingredient names, at most 25. If you see no food, return [].";

function recipesPrompt({ ingredients, staples, diet, surprise }) {
  const have = surprise
    ? "Suggest 6 popular, easy recipes. Mark every ingredient have=false."
    : "The person has these ingredients: " + ingredients.join(", ") + ". Basic staples (salt, pepper, cooking oil, water) are " + (staples ? "" : "NOT ") + "assumed available.";
  return (
    have +
    " Dietary needs: " + (diet.length ? diet.join(", ") : "none") + ". " +
    'Return ONLY a JSON array of 6 realistic recipes, best match first (fewest missing ingredients). Each item: {"title":string,"minutes":integer,"difficulty":"Easy"|"Medium"|"Hard","servings":integer,"ingredients":[{"name":string,"amount":number or null,"unit":string,"have":boolean}],"steps":[string]}. ' +
    "have is true only if the person listed that ingredient or it is an assumed staple. Never use an ingredient that conflicts with the dietary needs. Keep steps short and clear."
  );
}

export async function onRequestPost({ request, env }) {
  // Only allow requests coming from this same site.
  const origin = request.headers.get("Origin");
  try {
    if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: "forbidden" }, 403);
  } catch (e) {
    return json({ error: "forbidden" }, 403);
  }

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (limited(ip)) return json({ error: "rate_limited" }, 429);
  if (!env.GEMINI_API_KEY) return json({ error: "not_configured" }, 500);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: "bad_request" }, 400); }

  // The server builds the prompt, so this endpoint can't be used as a general-purpose AI proxy.
  let parts;
  if (body.task === "photo") {
    const data = body.image;
    if (typeof data !== "string" || data.length < 100 || data.length > 2_000_000) return json({ error: "bad_request" }, 400);
    parts = [{ text: PHOTO_PROMPT }, { inline_data: { mime_type: "image/jpeg", data } }];
  } else if (body.task === "recipes") {
    const ingredients = (Array.isArray(body.ingredients) ? body.ingredients : [])
      .filter((x) => typeof x === "string").map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 40);
    const diet = (Array.isArray(body.diet) ? body.diet : []).filter((d) => DIETS.includes(d));
    const surprise = !!body.surprise;
    if (!surprise && !ingredients.length) return json({ error: "bad_request" }, 400);
    parts = [{ text: recipesPrompt({ ingredients, staples: body.staples !== false, diet, surprise }) }];
  } else {
    return json({ error: "bad_request" }, 400);
  }

  const model = env.GEMINI_MODEL || "gemini-2.5-flash";
  let r;
  try {
    r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.7 },
      }),
    });
  } catch (e) {
    return json({ error: "upstream" }, 502);
  }
  if (r.status === 429) return json({ error: "rate_limited" }, 429);
  if (!r.ok) return json({ error: "upstream" }, 502);

  const data = await r.json();
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
  try {
    return json({ value: JSON.parse(text.replace(/```json|```/g, "").trim()) });
  } catch (e) {
    return json({ error: "bad_output" }, 502);
  }
}
