import Link from "next/link";
import { Brand } from "@/components/ui";
import { RequestForm } from "@/components/request-form";
import { WHATSAPP, waLink } from "@/lib/contact";

const SERVICES: [string, string][] = [
  ["تقييم الجاهزية", "تقييم شامل للمنشأة على معايير سباهي الخاصة بنوعها، ونسبة جاهزية محسوبة بنفس قواعد قرار الاعتماد."],
  ["خطة سد الفجوات", "كل نقص يتحول إلى مهمة واضحة: وش المطلوب، ومين المسؤول، ومتى تنتهي."],
  ["الوثائق والسياسات", "نجهّز معكم السياسات والإجراءات والسجلات المطلوبة، ونرتبها مثل ما يطلبها المقيّم."],
  ["تأهيل الفريق", "تدريب الكادر على المتطلبات اليومية وعلى الأسئلة المتوقعة يوم الزيارة."],
  ["الزيارة التجريبية", "محاكاة كاملة لزيارة الاعتماد قبل موعدها، عشان ما تكون الزيارة الحقيقية أول تجربة."],
  ["المتابعة حتى الاعتماد", "نتابع التقدم معكم خطوة بخطوة إلى يوم الزيارة."],
];

const STEPS: [string, string][] = [
  ["سجّل منشأتك", "حساب لمنشأتك على المنصة خلال دقائق."],
  ["قيّم نفسك", "عبّ اللي تعرفه، واللي ما تقدر تحكم عليه علّمه «يحتاج مستشار»."],
  ["اعرف مستواك", "تشوف نسبة جاهزيتك الحالية، وكم باقي لك توصل للاعتماد."],
  ["نوصلك للاعتماد", "نزوركم ونكمل التقييم، ونقدم لكم خطة وعرضاً على قد الشغل المطلوب."],
];

const SAMPLE: [string, number][] = [
  ["القيادة والإدارة", 82], ["مكافحة العدوى", 64], ["سلامة المرضى", 78], ["إدارة الأدوية", 58], ["المرافق والسلامة", 71],
];

const tone = (p: number) => (p >= 75 ? "bg-ok" : p >= 50 ? "bg-warn" : "bg-bad");

export default function Landing() {
  return (
    <div className="min-h-screen bg-canvas">
      {/* الشريط العلوي */}
      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5">
          <Link href="/" className="shrink-0"><Brand /></Link>
          <nav className="hidden gap-7 text-[13.5px] font-semibold text-muted md:flex">
            <a href="#services" className="hover:text-ink">الخدمات</a>
            <a href="#how" className="hover:text-ink">كيف نعمل</a>
            <a href="#who" className="hover:text-ink">لمن</a>
            <a href="#request" className="hover:text-ink">تواصل معنا</a>
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <Link href="/login" className="btn btn-ghost">دخول</Link>
            <Link href="/login?mode=up" className="btn btn-primary hidden sm:inline-flex">سجّل منشأتك</Link>
          </div>
        </div>
      </header>

      {/* الواجهة */}
      <section className="relative overflow-hidden bg-brand-900 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-[.06]"
          style={{ backgroundImage: "linear-gradient(to left, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)", backgroundSize: "56px 56px" }} />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:py-24">
          <div>
            <div className="mb-6 flex items-center gap-3 text-[12px] font-semibold text-accent-300">
              <span className="h-px w-10 bg-accent-300" />استشارات اعتماد سباهي
            </div>
            <h1 className="text-[28px] font-bold leading-[1.6] lg:text-[36px]">
              نجهّز منشأتك لاعتماد سباهي، من أول تقييم إلى يوم الزيارة
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-8 text-white/70">
              حلول الأسنان مكتب استشاري لمراكز الأسنان والمجمعات الطبية. نقيس جاهزيتكم على المعايير الوطنية،
              ونحدد اللي ناقص، ونشتغل معكم على إكماله حتى تكونون جاهزين للزيارة.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/login?mode=up" className="btn h-11 bg-accent-300 px-6 text-[14px] text-brand-900 hover:bg-white">ابدأ التقييم الذاتي</Link>
              <a href="#request" className="btn h-11 border border-white/30 px-6 text-[14px] text-white hover:border-white/70">اطلب زيارة تقييم</a>
            </div>
          </div>

          {/* مثال توضيحي لشكل النتيجة */}
          <div className="relative">
            <div className="absolute -inset-3 border border-white/10" aria-hidden="true" />
            <div className="relative bg-paper p-6 text-ink shadow-[0_30px_60px_-30px_rgba(0,0,0,.6)]">
              <div className="flex items-center justify-between">
                <div className="eyebrow">مستوى الجاهزية</div>
                <span className="chip bg-canvas text-[11px] text-muted">مثال توضيحي</span>
              </div>
              <div className="mt-3 flex items-end gap-3">
                <span className="num text-5xl font-semibold text-warn">71%</span>
                <span className="pb-2 text-[13px] text-muted">قريب من حد الاعتماد</span>
              </div>
              <div className="relative mt-4 h-2 bg-line">
                <div className="absolute inset-y-0 right-0 bg-warn" style={{ width: "71%" }} />
                <div className="absolute -inset-y-1 w-px bg-ink/60" style={{ right: "75%" }} />
              </div>
              <div className="mt-6 space-y-3.5">
                {SAMPLE.map(([l, p]) => (
                  <div key={l}>
                    <div className="flex justify-between text-[13px]"><span>{l}</span><span className="num text-muted">{p}%</span></div>
                    <div className="mt-1 h-1 bg-line"><div className={`h-full ${tone(p)}`} style={{ width: `${p}%` }} /></div>
                  </div>
                ))}
              </div>
              <div className="mt-6 border-t border-line pt-4 text-[13px] text-muted">
                <b className="text-ink">12</b> بند يحتاج مستشار · <b className="text-ink">2</b> معيار أساسي ناقص
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* الخدمات */}
      <section id="services" className="scroll-mt-16 border-b border-line">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-2xl">
            <div className="eyebrow">الخدمات</div>
            <h2 className="mt-2 text-[26px] font-bold leading-[1.6]">كل اللي تحتاجه المنشأة قبل الزيارة، في مكان واحد</h2>
          </div>
          <div className="mt-10 grid border-t border-line sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map(([t, d], i) => (
              <div key={t} className="border-b border-line py-7 sm:px-6 sm:[&:nth-child(odd)]:border-e lg:[&:nth-child(odd)]:border-e-0 lg:[&:not(:nth-child(3n))]:border-e">
                <div className="code text-[12px] text-accent">{String(i + 1).padStart(2, "0")}</div>
                <h3 className="mt-2 text-[17px] font-bold">{t}</h3>
                <p className="mt-2 text-[14px] leading-7 text-muted">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* كيف نعمل */}
      <section id="how" className="scroll-mt-16 border-b border-line bg-paper">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-2xl">
            <div className="eyebrow">كيف نعمل</div>
            <h2 className="mt-2 text-[26px] font-bold leading-[1.6]">تبدأ بنفسك، ونكمل معك</h2>
            <p className="mt-3 text-[15px] leading-8 text-muted">
              التقييم الذاتي يعطيك صورة أولية عن وضعك. البنود اللي تحتاج خبرة نكملها نحن، وبعدها تعرف بالضبط وش المطلوب للوصول.
            </p>
          </div>
          <ol className="mt-12 grid gap-8 md:grid-cols-4 md:gap-6">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="relative">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center border border-brand-700 text-[14px] font-semibold text-brand-700" style={{ fontFamily: "var(--font-latin)" }}>{i + 1}</span>
                  {i < STEPS.length - 1 && <span className="hidden h-px flex-1 bg-line-strong md:block" />}
                </div>
                <h3 className="mt-4 text-[16px] font-bold">{t}</h3>
                <p className="mt-1.5 text-[14px] leading-7 text-muted">{d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12">
            <Link href="/login?mode=up" className="btn btn-primary h-10 px-6">سجّل منشأتك وابدأ</Link>
          </div>
        </div>
      </section>

      {/* لمن */}
      <section id="who" className="scroll-mt-16 border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-2">
          <div>
            <div className="eyebrow">لمن</div>
            <h2 className="mt-2 text-[26px] font-bold leading-[1.6]">للمنشآت اللي تستعد للاعتماد أو لتجديده</h2>
            <div className="mt-8 divide-y divide-line border-y border-line">
              <div className="py-5">
                <h3 className="text-[16px] font-bold">مراكز الأسنان</h3>
                <p className="mt-1 text-[14px] leading-7 text-muted">على المعايير الوطنية لمراكز الأسنان.</p>
              </div>
              <div className="py-5">
                <h3 className="text-[16px] font-bold">المجمعات الطبية</h3>
                <p className="mt-1 text-[14px] leading-7 text-muted">مجمعات الأسنان والجلدية والتجميل، على معايير المراكز والمجمعات الطبية الخارجية.</p>
              </div>
            </div>
          </div>
          <div>
            <div className="eyebrow">ليش حلول الأسنان</div>
            <div className="mt-6 space-y-7">
              {[
                ["من داخل القطاع", "نعرف تفاصيل العمل اليومي في العيادة، فنطلب منكم اللي يناسب واقعكم مو قوائم نظرية."],
                ["نفس منهجية الاعتماد", "نقيس الجاهزية بنفس قواعد قرار الاعتماد، فالنسبة اللي تشوفها تعني شي فعلاً."],
                ["كل شي محفوظ ومتابَع", "تقييماتكم وتقدّمكم في منصة واحدة تشوفونها وقت ما تبغون."],
              ].map(([t, d]) => (
                <div key={t} className="flex gap-4">
                  <span className="mt-2 h-2 w-2 shrink-0 bg-accent" />
                  <div>
                    <h3 className="text-[16px] font-bold">{t}</h3>
                    <p className="mt-1 text-[14px] leading-7 text-muted">{d}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* التواصل */}
      <section id="request" className="scroll-mt-16 bg-brand-900 text-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div>
            <div className="mb-5 h-px w-14 bg-accent-300" />
            <h2 className="text-[28px] font-bold leading-[1.6]">خلّنا نبدأ</h2>
            <p className="mt-3 max-w-md text-[15px] leading-8 text-white/70">
              اطلب زيارة تقييم لمنشأتك، أو عرضاً للوصول للاعتماد، أو اسألنا أي سؤال. نرد عليك على رقمك.
            </p>
            {WHATSAPP && (
              <a href={waLink("السلام عليكم، أبغى أستفسر عن تجهيز منشأتي للاعتماد")} target="_blank" rel="noopener noreferrer"
                className="mt-8 inline-flex items-center gap-3 border border-white/20 px-5 py-3 text-[14px] font-semibold hover:border-white/60">
                واتساب <span className="code text-accent-300">{WHATSAPP}</span>
              </a>
            )}
          </div>
          <div className="border border-white/10 bg-white/[.03] p-6 sm:p-8">
            <RequestForm tone="dark" />
          </div>
        </div>
      </section>

      <footer className="bg-brand-900 text-white/45">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-white/10 px-5 py-6 text-[12px]">
          <span>حلول الأسنان للاستشارات وتطوير الأعمال</span>
          <span>جهة استشارية مستقلة، غير تابعة للمركز السعودي لاعتماد المنشآت الصحية.</span>
        </div>
      </footer>
    </div>
  );
}
