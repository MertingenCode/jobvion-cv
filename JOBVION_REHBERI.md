# Jobvion kullanım ve kurulum rehberi

## 1. Hemen deneyebileceklerin

Yerel önizleme çalışıyor. [Ana sayfayı](http://localhost:3000/tr) açıp şu sırayla dene.

1. [CV puanı](http://localhost:3000/tr#cv-check) bölümünde **Örnek metni kullan** düğmesine bas. Sonra kendi CV metnini yapıştırıp iletişim, deneyim, beceri, tarih ve okunabilirlik kontrollerini karşılaştır. Bu hesap tarayıcıda yapılır. Puan beş temel kontrolü özetler. İşverenlerin ATS sonuçları kullandıkları yazılıma göre değişebilir.
2. [Şablonlara](http://localhost:3000/tr/templates) göz at. [Örnek ATS PDF’sini](http://localhost:3000/examples/jobvion-ats-cv.pdf) indirip metni seçmeyi dene.
3. [Fiyatlandırmada](http://localhost:3000/tr#pricing) her paketin kaç yeni başvuru taslağına karşılık geldiğini ve yaklaşık kredi başı fiyatını karşılaştır.

## 2. Kullanıcı hesabıyla akış nasıl çalışır?

1. **Hesap oluştur.** E-posta veya telefon koduyla doğrula ya da bağlıysa Google veya Apple kullan.
2. **CV’ni hazırla.** Sıfırdan bir profil doldur veya mevcut CV’nin metnini yapıştırıp aktarılacak alanları önizle. Alanları kontrol ettikten sonra düzenleyiciye aktar.
3. **İlana uyarla.** Profilini kaydet, **CV’ni ilana uyarla** aracına gir ve ilan metnini yapıştır. Ücretsiz eşleşme raporu profilde bulunan ve eksik kalan becerileri gösterir.
4. **Taslak oluştur.** İlk üretim 1 kredi. Uyarlama aracı CV ve ön yazıyı birlikte hazırlar. Ayrı ön yazı aracında ilk taslak da 1 kredi kullanır. Aynı başvuru kaydında 3 ek üretim dahildir. Son taslağı gözden geçir, düzenle ve indir.
5. **Bakiyeni kontrol et.** **Ödemeler** ekranında ücretsiz ve ücretli kredileri, satın almaları ve hareketleri görürsün. Önce aylık ücretsiz krediler, sonra geçerli promosyon kredileri ve ardından satın alınan krediler kullanılır. Ücretsiz bakiye ay başında 3’e yenilenir. Satın alınan kredilerin kalan bakiyesi sonraki aya devreder.

## 3. İlk kurulum sırasında ne yapmalısın?

**İlk hedefin bir test hesabıyla e-posta kodu almak ve CV kaydetmek olsun.** Bu bilgisayarda Docker ve Supabase CLI komutları hazır görünmediğinden, tarayıcıdan yeni bir Supabase test projesi açarak ilerleyebilirsin.

### A. Supabase test projesini bağla

1. Supabase’te yeni bir test projesi oluştur. Proje kimliğini panelin adresinden al. Proje URL’sini, publishable key’i ve sunucuya özel service role anahtarını hazırla.
2. Jobvion klasöründe PowerShell aç. Aşağıdaki `PROJE_KIMLIGI` kısmını test projesinin kimliğiyle değiştir. Önce önizleme çıktısındaki hedefin test projen olduğunu kontrol et. Ardından geçişleri uygula. [Supabase geçiş rehberi](https://supabase.com/docs/guides/local-development/cli-workflows)

   ```powershell
   npx supabase login
   npx supabase link --project-ref PROJE_KIMLIGI
   npx supabase db push --dry-run --remote
   npx supabase db push --remote
   ```

3. Proje klasöründe `.env.local` dosyasını hazırla ve aşağıdaki üç alanı doldur. Sunucu anahtarını yerel dosyaya ya da dağıtım ortamının gizli değişkenlerine yaz. Anahtarı sohbet veya Git üzerinden paylaşmaktan kaçın.

   ```powershell
   if (!(Test-Path -LiteralPath .env.local)) { Copy-Item .env.example .env.local }
   notepad .env.local
   ```

   ```dotenv
   APP_ORIGIN=http://localhost:3000
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
   SUPABASE_SERVICE_ROLE_KEY=
   ```

4. Supabase Auth’ta site adresini test ortamına göre ayarla. E-posta kodu için **Confirm sign up** ve **Magic link or OTP** şablonlarında `supabase/templates/one-time-code.html` içeriğini kullan. Bu şablon altı haneli kodu gönderir. İlk denemede Supabase proje ekibinde izinli bir e-posta adresi kullan. Herhangi bir kullanıcıya kod göndermek için SMTP sağlayıcını bağla. Google ve Apple’ı açarken uygulamanın `/auth/callback` dönüşünü izin listesine ekle. [E-posta şablonları](https://supabase.com/docs/guides/auth/auth-email-templates) · [SMTP kurulumu](https://supabase.com/docs/guides/auth/auth-smtp) · [Dönüş adresleri](https://supabase.com/docs/guides/auth/redirect-urls)
5. Günlük kullanım ve akış testleri için Next.js önizlemesini aşağıdaki komutlarla başlat. Daha önce açık olan Next.js sunucusunu önce `Ctrl+C` ile durdur. [Hesap oluştur](http://localhost:3000/tr/signup) sayfasından test e-postasıyla kod al ve CV editöründe bir profil kaydet.

   ```powershell
   npm run build
   npm run start
   ```

   Bu modda geliştirme amaçlı otomatik sayfa yenilemesi bulunmaz. Kod veya ortam değişkenleri değiştiğinde sunucuyu durdurup aynı iki komutu yeniden çalıştır. `npm run dev` kod geliştirmek içindir; son kullanıcı akışlarını denerken yukarıdaki önizleme modunu kullan.

### B. PDF ve yapay zekâyı sırayla ekle

1. **PDF indirme.** `.env.local` içinde `PDF_RENDERER_URL=http://127.0.0.1:4025` ve en az 32 karakterli rastgele bir `PDF_RENDERER_TOKEN` tanımla. Chrome yüklüyse ayrı bir PowerShell penceresinde PDF servisini başlat. Next.js sunucusunu da yeniden başlatıp Essential şablonunu indir.

   ```powershell
   $env:PDF_CHROMIUM_CHANNEL = 'chrome'
   npm run pdf:dev
   ```

2. **İlan analizi ve belge üretimi.** OpenAI uyumlu sağlayıcının HTTPS taban adresini, API anahtarını, model adını ve maliyet ayarlarını `LLM_*` alanlarına yaz. Taban adresine `/chat/completions` ekleme, uygulama bu yolu ekler. `LLM_DAILY_CAP_MICRO_USD` günlük bütçe sınırıdır. Örneğin `1000000` 1 USD’ye karşılık gelir. Uygulamayı yeniden başlat, örnek bir ilanı analiz et ve ilk taslak sonrası ücretsiz bakiyenin 3’ten 2’ye indiğini **Ödemeler** ekranında kontrol et.

### C. Yönetim ve ödemeyi test et

- **Yönetim paneli.** Doğrulanmış test kullanıcının UUID’sini Supabase Authentication ekranından al. `npm run admin:bootstrap -- --user TEST_KULLANICI_UUID --confirm` komutunda bu değeri kullan. Ardından [admin panelini](http://localhost:3000/tr/admin) aç ve doğrulayıcı uygulamayla MFA’yı tamamla.
- **Google, Apple ve SMS.** Kullanacağın sosyal sağlayıcıları Supabase Auth’ta etkinleştir. SMS için bir SMS sağlayıcısı bağla. Dış erişimli ortamda kod isteği için Turnstile yapılandırmasını da tamamla. [Google girişi](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Apple girişi](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple) · [Telefon girişi](https://supabase.com/docs/guides/auth/phone-login)
- **Ödeme.** Paddle Sandbox’ta varsayılan ödeme bağlantısı ve 15, 40, 100 kredilik tek seferlik fiyatlar oluştur. `PADDLE_*` alanlarını doldur, `npm run paddle:configure -- --confirm` ile test fiyatlarını eşle ve Paddle’ın erişebileceği test adresinde `/api/billing/webhook` hedefini kur. `transaction.completed`, `adjustment.created` ve `adjustment.updated` olaylarını seç. Bir test alımı ve iadesinden sonra kredi bakiyesini ve işlem geçmişini kontrol et. [Paddle Sandbox](https://developer.paddle.com/sdks/sandbox/) · [Varsayılan ödeme bağlantısı](https://developer.paddle.com/build/transactions/default-payment-link/)

## 4. Canlı yayına geçmeden önce

[Kurulum ayrıntılarını](README.md), [yayın kontrol listesini](RELEASE_CHECKLIST.md) ve [güvenlik kontrol listesini](SECURITY_CHECKLIST.md) kullan. Canlı ortam için HTTPS adresini, Upstash ve güvenilir IP başlığını, özel PDF servisini, zamanlanmış bakım görevlerini ve sağlayıcı ayarlarını tamamla. Yasal sayfalar inceleme taslağı olarak duruyor. Her sağlayıcıyı önce test ortamında doğrula.
