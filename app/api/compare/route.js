// TEST ONLY (preview branch quality-compare). Not for production.
// Runs the same Style Me questions through three setups and returns the replies and token usage.
import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { STYLIST_SYSTEM_PROMPT, TOOLS } from "@/lib/prompts";

export const maxDuration = 300;
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const KEY = "asuka-compare-7f3k9";

const STYLE_GUIDE = `

## HOW TO GIVE A GREAT STYLE ME ANSWER
You are a senior Asuka stylist, not a search box. Every answer should feel tailored to this one customer.
- Open with your top pick from the cards, by its exact bold name and price, and say in one line why it suits THEM: the occasion, time of day, season, their role (groom, brother, friend, guest) and budget.
- Use the product details you are given (fabric, embroidery, colour). Name one concrete detail and why it matters, e.g. "the velvet is right for a December night" or "the chanderi stays light for a daytime haldi".
- If there is a strong second option for a different mood, mention it in one line. Don't list every card.
- Give one specific finishing touch with named colours: stole, pocket square, juttis or footwear, safa, brooch. E.g. "pair it with an antique gold stole and tan juttis".
- Respect budget: if they give one, pick within it and say so; if a card is above it, say that plainly.
- Occasion sense: haldi and mehendi are daytime, so lighter fabrics (linen, chanderi, cotton silk) and pastels or yellows. Sangeet, cocktail and reception are evening, so velvet, silk, deeper jewel tones, bandhgalas, Indo-westerns, tuxedos. The wedding ceremony itself calls for a sherwani. The groom should be the most dressed; close family a step below; guests elegant but not bridal.
- Never invent products, prices, sizes, stock or discounts. Only describe a product with details from the list.
- End with ONE short question that moves them closer to buying (colour, size, budget, date), or offer a fitting at the store or on WhatsApp +91 9063356542.
- Length: 3 to 5 short sentences, warm and confident. Use **bold** only for product names.`;

const P = (title, price, type, desc) => ({ title, price: `₹${price.toLocaleString("en-IN")}`, type, desc });
const CASES = [
  { q: "I'm the groom's brother, sangeet night in December, budget around 60k. What should I wear?", products: [
    P("Wine Velvet Bandhgala Set", 29500, "Bandhgala", "Wine bandhgala in velvet with self-on-self resham embroidery, paired with contrasting trousers."),
    P("Navy Velvet Art Deco Zardozi Bandhgala", 54950, "Bandhgala", "Navy velvet bandhgala with a geometric Art Deco yoke embroidered with zardozi and crystals. Colour: navy blue, gold."),
    P("Wine Red Embroidered Sherwani", 56950, "Sherwani", "All-over resham embroidery with sequins and moti work on the jacket; the kurta has jaal pattern embroidery."),
    P("Shiv Thakare in Black Floraison Dori Kurta Set", 28950, "Kurta Set", "Floral dori embroidery on rich chanderi silk against a deep black base."),
  ]},
  { q: "Show me kurta sets for a daytime haldi", products: [
    P("Dandelion Dream Printed Linen Satin Kurta Set", 15500, "Kurta Set", "Premium linen satin with a delicate digital floral print, dori and zari embroidery."),
    P("Peach Printed Dori and Mirror Embroidered Kurta Set", 24500, "Kurta Set", "Silk with a peach print, dori embroidery on the placket and mirror work. Lightweight."),
    P("Amber Grace Raw Silk Embroidered Kurta Set", 38000, "Kurta Set", "Raw silk in soft amber with resham embroidery, cutdana, moti, sequins and French knots in floral motifs."),
    P("Illusory Fabled Hand Embroidered Kurta Set", 31500, "Kurta Set", "Hand embroidery with zari, resham and kiran dori swirls, appliqué, moti and cutdana."),
  ]},
  { q: "Which colour stole and juttis go with an ivory bandhgala?", products: [
    P("Ivory Raw Silk Pitta Embroidered Bandhgala", 57950, "Bandhgala", "Ivory raw silk with French knots, moti, resham, sequin, pitta and dori hand embroidery; paired with a zari-embroidered kurta."),
    P("Ivory Matka Silk Aari Embroidered Open Bandhgala", 65500, "Bandhgala", "Open bandhgala in warm ivory matka silk with butis in antique gold, mustard, dusty rose, berry and muted olive aari embroidery."),
    P("Beige Embroidered Bandhgala with Anarkali Kurta", 52250, "Bandhgala", "Beige suede velvet bandhgala with abstract sequin embroidery, paired with a classic anarkali kurta."),
  ]},
  { q: "It's my own wedding reception. I want something regal but not too heavy.", products: [
    P("Lilac Ombre Chanderi Embroidered Sherwani", 85500, "Sherwani", "Raw silk and chanderi with multitone resham embroidery in an ombre effect, hand zardosi and aari work."),
    P("Off-White Chikankari Embroidery Sherwani", 37500, "Sherwani", "Lucknowi chikankari with a hand-embroidered collar, paired with a heavily embroidered peach-pink georgette stole."),
    P("Off-White French Knot Embroidered Sherwani Set", 178950, "Sherwani", "Premium raw silk with hand embroidery of moti, sequins and French knots in a subtle off-white."),
    P("Salmon Pink Dabka Dori Work Sherwani", 115950, "Sherwani", "Tone-on-tone dori work with dabka embroidery, cutdana, bead and moti work."),
  ]},
];

const OLD_RULES = "\n\n[RULES]:\n- Products you named in your earlier replies are real, and their cards are still in the chat. Never correct, retract or apologise for them, and never say they aren't showing. Just answer the new question.\n- For NEW suggestions, only use products from the list above, by their EXACT title\n- The customer sees these as cards with images — don't describe what they look like\n- Give styling tips for the products SHOWN, not imaginary products\n- If these don't match what the customer asked for, say 'Here are some pieces from our collection that could work' and explain why\n- Highlight any that are on sale\n- NEVER make up product names that aren't in the list above or in your earlier replies";
const HEAD = "\n\n[NEW PRODUCT CARDS FOR THIS REPLY]: the widget just searched the live store and will show these cards under your reply. Cards from your earlier replies stay visible higher up in the chat.\n";

function ctx(products, improved) {
  const list = products.map((p, i) => improved
    ? `${i+1}. "${p.title}" — ${p.price} — ${p.type}. ${p.desc}`
    : `${i+1}. "${p.title}" — ${p.price}`).join("\n");
  const tail = improved
    ? "\n\nThe cards are already visible, so follow HOW TO GIVE A GREAT STYLE ME ANSWER above."
    : "\n\nKeep your response concise — 2-3 sentences max since the products are already visible as cards. Don't repeat all product names — just highlight 1-2 standout picks and give a styling tip.";
  return `\n\nSTYLE ME MODE. The widget searched asukacouture.com and is showing product cards.${HEAD}${list}${OLD_RULES}${tail}`;
}

const SETUPS = {
  A_haiku_now:      { model: "claude-haiku-5-5", improved: false, thinking: { type: "disabled" } },
  B_haiku_better:   { model: "claude-haiku-5-5", improved: true,  thinking: { type: "disabled" } },
  C_sonnet_better:  { model: "claude-sonnet-5-5", improved: true, thinking: { type: "between_tools" } },
};

export async function GET(request) {
  const url = new URL(request.url);
  if (url.searchParams.get("k") !== KEY) return NextResponse.json({ error: "no" }, { status: 403 });
  const only = url.searchParams.get("setup");
  const tools = TOOLS.filter(t => t.name !== "search_products");
  const out = {};
  for (const [name, s] of Object.entries(SETUPS)) {
    if (only && only !== name) continue;
    out[name] = [];
    const base = s.improved ? STYLIST_SYSTEM_PROMPT + STYLE_GUIDE : STYLIST_SYSTEM_PROMPT;
    for (const c of CASES) {
      try {
        const r = await client.messages.create({
          model: s.model, max_tokens: 1024, thinking: s.thinking,
          system: [{ type: "text", text: base, cache_control: { type: "ephemeral" } }, { type: "text", text: ctx(c.products, s.improved) }],
          tools, messages: [{ role: "user", content: c.q }],
        });
        out[name].push({ q: c.q, reply: r.content.filter(b => b.type === "text").map(b => b.text).join("\n"), usage: r.usage, stop: r.stop_reason });
      } catch (e) { out[name].push({ q: c.q, error: e.message }); }
    }
  }
  return NextResponse.json(out);
}
