import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { STYLIST_SYSTEM_PROMPT, TOOLS, STORE_INFO, WHATSAPP_NUMBER } from "@/lib/prompts";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = process.env.STYLIST_MODEL || "claude-haiku-5-5";
const MAX_HISTORY = 10; // last 10 messages (about 5 back-and-forths)

async function generateDesignImage(prompt) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) { console.error("No REPLICATE_API_TOKEN"); return null; }
  try {
    // Let the customer's prompt do the work — minimal wrapping
    const enhanced = `${prompt}. Indian menswear, premium quality, studio photograph.`;

    const res = await fetch("https://api.replicate.com/v1/models/google/nano-banana-pro/predictions", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "wait" },
      body: JSON.stringify({
        input: {
          prompt: enhanced,
          aspect_ratio: "3:4",
          safety_tolerance: 4,
          number_of_images: 1,
          allow_fallback_model: true,
        },
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("Nano Banana Pro error:", res.status, err);
      return null;
    }

    const pred = await res.json();
    // Handle different output formats
    if (pred.output?.images?.[0]?.url) return pred.output.images[0].url;
    if (typeof pred.output === "string") return pred.output;
    if (Array.isArray(pred.output) && pred.output[0]) {
      const first = pred.output[0];
      return typeof first === "string" ? first : first?.url || null;
    }

    // Poll if not ready yet
    if (pred.urls?.get) {
      for (let i = 0; i < 60; i++) {
        await new Promise(r => setTimeout(r, 1000));
        const poll = await fetch(pred.urls.get, { headers: { Authorization: `Bearer ${token}` } });
        const p = await poll.json();
        if (p.status === "succeeded") {
          if (p.output?.images?.[0]?.url) return p.output.images[0].url;
          if (typeof p.output === "string") return p.output;
          if (Array.isArray(p.output) && p.output[0]) {
            const first = p.output[0];
            return typeof first === "string" ? first : first?.url || null;
          }
          return null;
        }
        if (p.status === "failed" || p.status === "canceled") {
          console.error("Nano Banana Pro failed:", p.error);
          return null;
        }
      }
    }
    return null;
  } catch (err) {
    console.error("Nano Banana Pro error:", err.message);
    return null;
  }
}

async function executeTool(name, input) {
  switch (name) {
    case "generate_design_brief": {
      const imageUrl = await generateDesignImage(input.image_prompt);
      return {
        type: "design_brief",
        data: {
          occasion: input.occasion || "", garment_type: input.garment_type || "",
          color_palette: input.color_palette || "", fabric: input.fabric || "Not specified",
          embroidery_detail: input.embroidery_detail || "Not specified",
          silhouette: input.silhouette || "Not specified",
          additional_notes: input.additional_notes || "",
          image_prompt: input.image_prompt || "", image_url: imageUrl,
          whatsapp_number: WHATSAPP_NUMBER,
        },
        text: imageUrl ? "Design created with AI visualization." : "Design brief created.",
      };
    }
    case "get_store_info": {
      const city = input.city?.toLowerCase();
      if (city === "all") return { type: "stores", data: STORE_INFO, text: "All stores." };
      return STORE_INFO[city]
        ? { type: "store", data: STORE_INFO[city], text: `Store info for ${city}.` }
        : { type: "stores", data: STORE_INFO, text: "All stores." };
    }
    case "search_products":
      return { type: "info", text: "Product cards are shown by the widget in Style Me mode. Ask the customer to tap the Style Me tab to browse the live collection." };
    default: return { type: "error", text: `Unknown tool: ${name}` };
  }
}

export async function POST(request) {
  try {
    const { messages, mode, clientProducts } = await request.json();
    if (!messages?.length) return NextResponse.json({ error: "Messages required" }, { status: 400 });

    // Send only the last few turns, not the whole chat, to keep each call small
    let claudeMessages = messages.slice(-MAX_HISTORY).map(m => ({
      role: m.role === "bot" ? "assistant" : m.role,
      content: m.text || m.content,
    }));
    while (claudeMessages.length && claudeMessages[0].role !== "user") claudeMessages.shift();
    if (!claudeMessages.length) return NextResponse.json({ error: "Messages required" }, { status: 400 });

    // Build product context from client-side search
    let productContext = "";
    if (clientProducts?.length) {
      productContext = "\n\n[NEW PRODUCT CARDS FOR THIS REPLY]: the widget just searched the live store and will show these cards under your reply. Cards from your earlier replies stay visible higher up in the chat.\n" +
        clientProducts.map((p, i) =>
          `${i+1}. "${p.title}" — ${p.price}${p.onSale ? ` (was ${p.compareAtPrice}, ${p.discount}% OFF!)` : ""}${p.type ? ` — ${String(p.type).slice(0, 40)}` : ""}${p.desc ? `. ${String(p.desc).slice(0, 300)}` : ""}`
        ).join("\n") +
        "\n\n[RULES]:\n- Products you named in your earlier replies are real, and their cards are still in the chat. Never correct, retract or apologise for them, and never say they aren't showing. Just answer the new question.\n- For NEW suggestions, only use products from the list above, by their EXACT title\n- The customer sees these as cards with images — don't describe what they look like\n- Give styling tips for the products SHOWN, not imaginary products\n- If these don't match what the customer asked for, say 'Here are some pieces from our collection that could work' and explain why\n- Highlight any that are on sale\n- NEVER make up product names that aren't in the list above or in your earlier replies";
    }

    const modeCtx = mode === "design"
      ? "\n\nDESIGN MODE. Gather vision quickly (1-2 questions max), then use generate_design_brief. Write an extremely detailed image_prompt for luxury Indian menswear. In this mode no product cards are shown. If the customer asks to see ready-made pieces from the collection, tell them to tap the Style Me tab at the top to browse the live collection. Never say the catalog is unavailable or that you are having trouble reaching it."
      : `\n\nSTYLE ME MODE. The widget searched asukacouture.com and is showing product cards.${productContext || "\n\nNo products were found for this search. DON'T say 'I can't access the catalog'. Instead say 'I couldn't find an exact match for that — could you try a different garment type like kurta set, sherwani, or bandhgala?' Also suggest WhatsApp +91 9063356542 for personalized help."}\n\nThe cards are already visible, so follow HOW TO GIVE A GREAT STYLE ME ANSWER: 3 to 5 short sentences, your top pick first, and don't list every card.`;

    // The server can't search the catalog (Shopify blocks Vercel); the widget does it in the browser.
    // So never offer search_products to the model, in any mode.
    const tools = TOOLS.filter(t => t.name !== "search_products");

    // Stable prompt first (cached), per-request context after it
    const system = [
      { type: "text", text: STYLIST_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
      { type: "text", text: modeCtx },
    ];

    let response = await client.messages.create({
      model: MODEL, max_tokens: 1024, thinking: { type: "disabled" },
      system, tools, messages: claudeMessages,
    });

    const toolResults = [];
    let iterations = 0;
    while (response.stop_reason === "tool_use" && iterations < 3) {
      iterations++;
      const toolUses = response.content.filter(b => b.type === "tool_use");
      const results = [];
      for (const tu of toolUses) {
        const result = await executeTool(tu.name, tu.input);
        toolResults.push({ tool: tu.name, ...result });
        results.push({ type: "tool_result", tool_use_id: tu.id, content: JSON.stringify(result) });
      }
      response = await client.messages.create({
        model: MODEL, max_tokens: 1024, thinking: { type: "disabled" },
        system, tools,
        messages: [...claudeMessages, { role: "assistant", content: response.content }, { role: "user", content: results }],
      });
    }

    let replyText = response.content.filter(b => b.type === "text").map(b => b.text).join("\n");
    if (!replyText.trim()) replyText = "I couldn't answer that one. Could you rephrase it, or message us on WhatsApp at +91 9063356542?";
    console.log("usage", JSON.stringify(response.usage));
    const res = { reply: replyText, products: clientProducts || [], design: null, stores: null };
    for (const r of toolResults) {
      if (r.type === "design_brief") res.design = r.data;
      if (r.type === "store" || r.type === "stores") res.stores = r.data;
    }
    return NextResponse.json(res);
  } catch (error) {
    console.error("Chat API error:", error.message);
    return NextResponse.json({ reply: "I'm having a moment — could you try that again?", products: [], design: null }, { status: 500 });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" } });
}
