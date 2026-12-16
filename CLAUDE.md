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

## Products sent from the chat

Photos and texts for a new product go in `product-drops/<name>/` (see `product-drops/README.md`).
They appear in the CMS «الوارد» after the owner merges the pull request.
