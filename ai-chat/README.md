# AI Chat (OpenRouter)

موقع شات خاص، مستقل تماماً عن المتجر، مربوط بحساب OpenRouter ديالك.
خدام على نفس الدومين ولكن غير من رابط سري طويل:

    https://boutiqueamani-maroc.com/<48-حرف-عشوائي>/

أي عنوان آخر كيمشي للمتجر بحال ديما، والرابط السري ما كيبانش لا فـ Google لا فشي بلاصة.

## المميزات
- اختيار أي نموذج من OpenRouter (بحث، مفضلة، فلترة: صور / تفكير / مجاني، ترتيب بالثمن أو السياق)
- الرصيد المتبقي ديال OpenRouter الفوق، وكيتحدث بعد كل رسالة
- الردود كتجي مباشرة (streaming) مع Markdown، جداول، كود مع زر نسخ
- تكلفة كل رد وعدد الـ tokens
- إرفاق صور (للنماذج اللي كتدعمها)، لصق ولا سحب وإفلات
- وضع "تفكير" و"بحث فالإنترنت"
- المحادثات محفوظة فالسيرفر (كتلقاهم فالتيليفون والحاسوب)، تثبيت، إعادة تسمية، حذف
- تعديل رسالة، إعادة توليد، إيقاف الرد
- تعليمات النظام، درجة الإبداع، وضع داكن / فاتح
- مفتاح OpenRouter كيبقى فالسيرفر، عمرو ما كيوصل للمتصفح

## التثبيت على السيرفر (مرة وحدة)
من بعد ما يتدمج هاد الكود فـ `main`، دخل للسيرفر بـ SSH وكتب:

    curl -fsSL https://raw.githubusercontent.com/xcxc75066-dev/newgame/main/ai-chat/deploy/setup.sh | bash

غادي يطلب منك مفتاح OpenRouter (من https://openrouter.ai/settings/keys)، ومن بعد كيعطيك الرابط السري.

- باش تشوف الرابط مرة أخرى: `amani-chat-link`
- باش تبدل المفتاح: `nano /opt/amani-chat/.env` ومن بعد `systemctl restart amani-chat`
- باش تدير رابط جديد (والقديم يحبس): `curl -fsSL .../ai-chat/deploy/setup.sh | AMANI_CHAT_NEW_LINK=1 bash`

## التجربة محلياً

    python3 tests/fake_openrouter.py 5199 &
    OPENROUTER_API_KEY=test-key CHAT_SECRET_PATH=local_test_secret_123456789 \
    OPENROUTER_BASE_URL=http://127.0.0.1:5199/api/v1 python3 server.py --port 5100
    # http://127.0.0.1:5100/local_test_secret_123456789/
