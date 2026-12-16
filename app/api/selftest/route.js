// TEST ONLY (branch better-answers-test). Calls the real /api/chat handler with what the new widget sends.
import { NextResponse } from "next/server";
import { POST as chat } from "../chat/route";

const KEY = "asuka-selftest-4m8q2";
const P = (title, price, type, desc) => ({ title, handle: "", type, desc, price: `₹${price.toLocaleString("en-IN")}`, priceRaw: price, onSale: false, discount: 0, compareAtPrice: null, image: null, url: "" });
const KURTA = [
  P("Indigo Cosmos Hand Embroidered Kurta Set", 31500, "Kurta Set", "Step into a realm of celestial elegance with the Indigo Cosmos Hand Embroidered Kurta Set. This exquisite ensemble features a mesmerizing blend of indigo and purple hues, reminiscent of a cosmic night sky, with intricate"),
  P("Rosewood Bloom Sequin Embroidered Kurta Set", 29500, "Kurta Set", "Embrace tranquility and elegance with the Nirvana Lunaire Tie-Dye Embroidered Kurta Set. Crafted in Chanderi silk, its indigo and twilight hues echo a serene lunar night. The tie-dye flows like moonlit ripples, while resham,"),
  P("Peacock's Whisper Hand-Painted Silk Kurta Set", 32500, "Kurta Set", "This exquisite white silk kurta features a stunning hand-painted abstract design, making it a true work of art. The intricate cutdana embroidery enhances its luxurious appeal, adding a touch of elegance and texture. Crafted"),
  P("Sunlit Meadow Embroidered Kurta Set", 24000, "Kurta Set", "The Sunlit Meadow Embroidered Kurta Set offers a delicate yet vibrant appeal, embodying the charm of a sun-kissed field in full bloom. Crafted from luxurious fabric, the kurta features a digital print accented with intricate"),
];
const BUNDI = [
  P("Floral Meadow Kurta Bundi Set", 31500, "Kurta Bundi Set", ""),
  P("Slate Sky Dori Kurta Bundi Set", 34500, "Kurta Bundi Set", ""),
];
const SANGEET = [
  P("Wine Velvet Bandhgala Set", 29500, "Bandhgala", "Featuring a wine bandhgala in velvet base with self-on-self resham embroidery. It is paired with contrasting trousers."),
  P("Navy Velvet Art Deco Zardozi Bandhgala", 54950, "Bandhgala", "A navy velvet bandhgala with a geometric Art Deco-inspired yoke, embroidered with zardozi and crystals. Fabric: Velvet. Colour: Navy Blue, Gold."),
  P("Wine Red Embroidered Sherwani", 56950, "Sherwani", "As intoxicating as wine, this gorgeous Wine Red Embroidered Sherwani features all-over resham embroidery embellished with sequins and moti work on the jacket, the kurta features jaal pattern embroidery."),
];
const CASES = [
  { name: "kurta set follow-up (your exact message)", messages: [
      { role: "user", text: "Show me kurta sets" },
      { role: "bot", text: "Here are some pieces from our collection: the **Floral Meadow Kurta Bundi Set** at ₹31,500 and the **Slate Sky Dori Kurta Bundi Set** at ₹34,500 are lovely festive picks." },
      { role: "user", text: "No only kurta set not kurta bundi set" } ], products: KURTA },
  { name: "sangeet, groom's brother, 60k", messages: [{ role: "user", text: "I'm the groom's brother, sangeet night in December, budget around 60k. What should I wear?" }], products: SANGEET },
  { name: "follow-up keeps earlier picks", messages: [
      { role: "user", text: "I'm the groom's brother, sangeet night in December, budget around 60k. What should I wear?" },
      { role: "bot", text: "My top pick is the **Navy Velvet Art Deco Zardozi Bandhgala** at ₹54,950." },
      { role: "user", text: "Any kurta sets instead, something lighter for dancing?" } ], products: KURTA },
];

export async function GET(request) {
  if (new URL(request.url).searchParams.get("k") !== KEY) return NextResponse.json({ error: "no" }, { status: 403 });
  const out = [];
  const reps = Number(new URL(request.url).searchParams.get("reps") || 1);
  for (let n = 0; n < reps; n++) for (const c of CASES) {
    const r = await chat(new Request("http://local/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: c.messages, mode: "style", clientProducts: c.products }) }));
    const j = await r.json();
    out.push({ case: c.name, status: r.status, reply: j.reply, cards: (j.products || []).map(p => p.title) });
  }
  return NextResponse.json(out);
}
