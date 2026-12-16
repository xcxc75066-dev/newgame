# Notes for Claude (Amani Boutique)

## Writing style for product content (always)

Every text a customer reads about a product — titles, descriptions, captions on product images, ad texts —
follows these rules. The owner chose this style; keep it for every new product.

- **Language:** Modern Standard Arabic (العربية الفصحى). Never Moroccan Darija in product content.
- **Tone:** formal and impersonal. Never address the customer directly: no «أنت», no imperatives
  («اطلب»، «قطّع»، «جرّب»), no questions to the customer («لماذا ستعجبك؟»).
- **Describe the product and its benefits** with verbal nouns and neutral sentences:
  «تقطيع البصل بضغطة واحدة ودون دموع»، «سهلة التنظيف»، «مزايا المنتج».
- **Facts only:** what the photos and the owner's information show. Never invent materials, sizes,
  guarantees, certifications or origins.

| Instead of | Write |
|---|---|
| لماذا ستعجبك؟ | مزايا المنتج |
| اطلب وأنت مطمئن | طلب آمن ومضمون |
| قطّع وافرم وابشر في ثوانٍ | تقطيع وفرم وبشر في ثوانٍ |
| افتح الطرد وتحقّق منه قبل الدفع | إمكانية فتح الطرد قبل الدفع |
| لأي استفسار، راسلنا عبر واتساب | خدمة العملاء متوفرة عبر واتساب |

The usual reassurance block for product images: «طلب آمن ومضمون» — التوصيل إلى جميع مدن المغرب ·
الدفع عند الاستلام · إمكانية فتح الطرد قبل الدفع · خدمة العملاء متوفرة عبر واتساب.

Product images use the brand colors: dark green `#0a3a2a`, gold `#c5a059`, the Alexandria font, and
"Boutique Amani" in the footer band. The AI prompts in `ai_writer.py` (`INSTRUCTIONS`, `FILL_INSTRUCTIONS`)
already follow this style; keep them in line with it.

## The AI chat on the product page («💬 مساعد المنتج»)

- Runs on Google Gemini (`AMANI_AI_KEY`), through `AiWriter.chat` (`assistant.py`).
- Answers **only from the product page's data**: title, description, price, options, stock, and the shop texts
  the page shows (`PAGE_TEXTS` in `assistant.py`, keep it equal to what `landing.html` shows). Nothing else.
  When the page does not say it: «هذه المعلومة غير متوفرة في صفحة المنتج حالياً» + the WhatsApp number.
- Answers follow the same writing style: formal Modern Standard Arabic, impersonal, 1–2 sentences.
- Above the chat: **4 suggested questions made by Gemini for each product**, answerable from its page data, about
  the product itself (at most one about delivery / payment). Kept until the product's data changes; simple
  generic questions show only until they are ready. Never fixed questions like «شنو الألوان؟» for every product.

## Categories are automatic

- The owner does not choose categories. A product saved or published without a category gets one by itself
  (`auto_categorize` in `app.py`, Gemini `AiWriter.categorize`): an existing category that really fits, or, when
  none fits, a **new broad category** in Modern Standard Arabic (for example «أدوات المطبخ») that is created and
  shown in the menu. Never force a product into an unrelated category (a vegetable cutter is not «ملابس شتوية»).
- Products that already have categories are never changed.

## Products sent from the chat

Photos and texts for a new product go in `product-drops/<name>/` (see `product-drops/README.md`).
They appear in the CMS «الوارد» after the owner merges the pull request.
