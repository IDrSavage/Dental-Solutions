"use client";
import Link from "next/link";
import { Brand } from "@/components/ui";
import { RequestForm } from "@/components/request-form";
import { LangToggle, useLang } from "@/components/lang";
import { WHATSAPP, waLink } from "@/lib/contact";

type Pair = [string, string];
const P = (ar: Pair, en: Pair) => ({ ar, en });

const SERVICES = [
  P(["تقييم الجاهزية", "تقييم شامل للمنشأة وفق معايير سباهي الخاصة بنوعها، مع نسبة جاهزية تُحتسب بقواعد قرار الاعتماد نفسها."],
    ["Readiness assessment", "A full assessment of your facility against the CBAHI standards for its type, with a readiness score calculated by the same rules as the accreditation decision."]),
  P(["خطة سد الفجوات", "يتحوّل كل نقص إلى مهمة محددة: المطلوب إنجازه، والمسؤول عنه، وموعد إتمامه."],
    ["Gap closure plan", "Every gap becomes a clear task: what is needed, who owns it, and when it is due."]),
  P(["الوثائق والسياسات", "نُعِدّ معكم السياسات والإجراءات والسجلات المطلوبة، ونرتّبها وفق ما يطلبه المقيّم."],
    ["Documents and policies", "We prepare the required policies, procedures and records with you, organised the way the surveyor asks for them."]),
  P(["تأهيل الفريق", "تدريب العاملين على المتطلبات اليومية وعلى الأسئلة المتوقعة يوم الزيارة."],
    ["Team preparation", "Staff training on the daily requirements and on the questions to expect on survey day."]),
  P(["الزيارة التجريبية", "محاكاة كاملة لزيارة الاعتماد قبل موعدها، حتى لا تكون الزيارة الفعلية أول تجربة للمنشأة."],
    ["Mock survey", "A full rehearsal of the accreditation visit ahead of time, so the real visit is not your first."]),
  P(["المتابعة حتى الاعتماد", "نتابع التقدّم معكم خطوة بخطوة حتى يوم الزيارة."],
    ["Follow-up to accreditation", "We track progress with you step by step until survey day."]),
];

const STEPS = [
  P(["تسجيل المنشأة", "إنشاء حساب للمنشأة على المنصة خلال دقائق."], ["Register your facility", "Create an account for your facility in minutes."]),
  P(["التقييم الذاتي", "تجيبون عن بنود المعايير بحسب واقع منشأتكم، وما يتعذّر عليكم الحكم فيه تختارون له «يحتاج إلى مستشار» ليستكمله فريقنا."],
    ["Self-assessment", "Answer the standard items as they apply to your facility, and mark anything you cannot judge as “Needs consultant” for our team to complete."]),
  P(["معرفة مستوى الجاهزية", "تظهر لكم نسبة الجاهزية الحالية، والمسافة المتبقية لبلوغ حد الاعتماد."],
    ["See your level", "See your current readiness score and how far you are from accreditation."]),
  P(["الوصول إلى الاعتماد", "يزور فريقنا منشأتكم ويستكمل التقييم، ثم يقدّم لكم خطة عمل وعرضاً."],
    ["We take you there", "We visit, complete the assessment, and give you a plan and a quote."]),
];

const WHY = [
  P(["من داخل القطاع", "نعرف تفاصيل العمل اليومي في العيادة، فنطلب منكم ما يناسب واقعكم لا قوائم نظرية."],
    ["From inside the field", "We know the daily work of a clinic, so we ask for what fits your reality, not theoretical checklists."]),
  P(["منهجية الاعتماد نفسها", "نقيس الجاهزية بقواعد قرار الاعتماد نفسها، فتكون النسبة التي تظهر لكم ذات دلالة فعلية."],
    ["The same method as accreditation", "We measure readiness by the same rules as the accreditation decision, so the score you see actually means something."]),
  P(["كل شيء محفوظ ومتابَع", "تقييماتكم وتقدّمكم في منصة واحدة تطّلعون عليها في أي وقت."],
    ["Everything saved and tracked", "Your assessments and progress live in one platform you can open any time."]),
];

const SAMPLE: [string, string, number][] = [
  ["القيادة والإدارة", "Leadership", 82], ["مكافحة العدوى", "Infection control", 64], ["سلامة المرضى", "Patient safety", 78],
  ["إدارة الأدوية", "Medication management", 58], ["المرافق والسلامة", "Facility and safety", 71],
];

const tone = (p: number) => (p >= 75 ? "bg-ok" : p >= 50 ? "bg-warn" : "bg-bad");

export default function Landing() {
  const { t, lang } = useLang();
  return (
    <div className="min-h-screen bg-canvas">
      {/* الشريط العلوي */}
      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5">
          <Link href="/" className="shrink-0"><Brand /></Link>
          <nav className="hidden gap-7 text-[13.5px] font-semibold text-muted md:flex">
            <a href="#services" className="hover:text-ink">{t("الخدمات", "Services")}</a>
            <a href="#how" className="hover:text-ink">{t("كيف نعمل", "How it works")}</a>
            <a href="#who" className="hover:text-ink">{t("لمن", "Who it is for")}</a>
            <a href="#disclaimer" className="hover:text-ink">{t("توضيح", "Disclaimer")}</a>
            <a href="#request" className="hover:text-ink">{t("تواصل معنا", "Contact")}</a>
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <LangToggle />
            <Link href="/login" className="btn btn-ghost">{t("تسجيل الدخول", "Sign in")}</Link>
            <Link href="/login?mode=up" className="btn btn-primary hidden sm:inline-flex">{t("تسجيل المنشأة", "Register your facility")}</Link>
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
              <span className="h-px w-10 bg-accent-300" />{t("استشارات اعتماد سباهي", "CBAHI accreditation consulting")}
            </div>
            <h1 className="hl text-[28px] font-bold lg:text-[36px]">
              {t("نُهيّئ منشأتكم لاعتماد سباهي، من التقييم الأول إلى يوم الزيارة", "We prepare your facility for CBAHI accreditation, from the first assessment to survey day")}
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-8 text-white/70">
              {t("حلول الأسنان مكتب استشاري لمراكز الأسنان والمجمعات الطبية. نقيس جاهزيتكم وفق المعايير الوطنية، ونحدّد مواطن النقص، ونعمل معكم على استكمالها حتى تكونوا جاهزين للزيارة.",
                "Dental Solutions is a consulting office for dental centers and medical complexes. We measure your readiness against the national standards, pinpoint what is missing, and work with you to close it until you are ready for the visit.")}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/login?mode=up" className="btn h-11 bg-accent-300 px-6 text-[14px] text-brand-900 hover:bg-white">{t("بدء التقييم الذاتي", "Start the self-assessment")}</Link>
              <a href="#request" className="btn h-11 border border-white/30 px-6 text-[14px] text-white hover:border-white/70">{t("طلب زيارة تقييم", "Request an assessment visit")}</a>
            </div>
          </div>

          {/* مثال توضيحي لشكل النتيجة */}
          <div className="relative">
            <div className="absolute -inset-3 border border-white/10" aria-hidden="true" />
            <div className="relative bg-paper p-6 text-ink shadow-[0_30px_60px_-30px_rgba(0,0,0,.6)]">
              <div className="flex items-center justify-between">
                <div className="eyebrow">{t("مستوى الجاهزية", "Readiness level")}</div>
                <span className="chip bg-canvas text-[11px] text-muted">{t("مثال توضيحي", "Illustrative example")}</span>
              </div>
              <div className="mt-3 flex items-end gap-3">
                <span className="num text-5xl font-semibold text-warn">71%</span>
                <span className="pb-2 text-[13px] text-muted">{t("قريب من حد الاعتماد", "Close to the accreditation mark")}</span>
              </div>
              <div className="relative mt-4 h-2 bg-line">
                <div className="absolute inset-y-0 start-0 bg-warn" style={{ width: "71%" }} />
                <div className="absolute -inset-y-1 w-px bg-ink/60" style={{ insetInlineStart: "75%" }} />
              </div>
              <div className="mt-6 space-y-3.5">
                {SAMPLE.map(([ar, en, p]) => (
                  <div key={en}>
                    <div className="flex justify-between text-[13px]"><span>{t(ar, en)}</span><span className="num text-muted">{p}%</span></div>
                    <div className="mt-1 h-1 bg-line"><div className={`h-full ${tone(p)}`} style={{ width: `${p}%` }} /></div>
                  </div>
                ))}
              </div>
              <div className="mt-6 border-t border-line pt-4 text-[13px] text-muted">
                {lang === "en"
                  ? <><b className="text-ink">12</b> items need a consultant · <b className="text-ink">2</b> core standards incomplete</>
                  : <>بنود تحتاج إلى مستشار: <b className="text-ink">12</b> · معايير أساسية غير مكتملة: <b className="text-ink">2</b></>}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* الخدمات */}
      <section id="services" className="scroll-mt-16 border-b border-line">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-2xl">
            <div className="eyebrow">{t("الخدمات", "Services")}</div>
            <h2 className="hl mt-2 text-[26px] font-bold">{t("كل ما تحتاجه المنشأة قبل الزيارة، في مكان واحد", "Everything your facility needs before the visit, in one place")}</h2>
          </div>
          <div className="mt-10 grid border-t border-line sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map((s, i) => (
              <div key={s.en[0]} className="border-b border-line py-7 sm:px-6 sm:[&:nth-child(odd)]:border-e lg:[&:nth-child(odd)]:border-e-0 lg:[&:not(:nth-child(3n))]:border-e">
                <div className="code text-[12px] text-accent">{String(i + 1).padStart(2, "0")}</div>
                <h3 className="mt-2 text-[17px] font-bold">{s[lang][0]}</h3>
                <p className="mt-2 text-[14px] leading-7 text-muted">{s[lang][1]}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* كيف نعمل */}
      <section id="how" className="scroll-mt-16 border-b border-line bg-paper">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="max-w-2xl">
            <div className="eyebrow">{t("كيف نعمل", "How it works")}</div>
            <h2 className="hl mt-2 text-[26px] font-bold">{t("تبدؤون بأنفسكم، ونستكمل معكم", "You start, we finish it with you")}</h2>
            <p className="mt-3 text-[15px] leading-8 text-muted">
              {t("يمنحكم التقييم الذاتي صورة أولية عن وضع منشأتكم. أما البنود التي تتطلب خبرة متخصصة فيستكملها فريقنا، وبعدها تتضح لكم المتطلبات اللازمة لبلوغ الاعتماد.",
                "The self-assessment gives you a first picture of where you stand. We complete the items that need expertise, and then you know exactly what it takes to get there.")}
            </p>
          </div>
          <ol className="mt-12 grid gap-8 md:grid-cols-4 md:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.en[0]} className="relative">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center border border-brand-700 text-[14px] font-semibold text-brand-700" style={{ fontFamily: "var(--font-latin)" }}>{i + 1}</span>
                  {i < STEPS.length - 1 && <span className="hidden h-px flex-1 bg-line-strong md:block" />}
                </div>
                <h3 className="mt-4 text-[16px] font-bold">{s[lang][0]}</h3>
                <p className="mt-1.5 text-[14px] leading-7 text-muted">{s[lang][1]}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12">
            <Link href="/login?mode=up" className="btn btn-primary h-10 px-6">{t("تسجيل المنشأة والبدء", "Register your facility and start")}</Link>
          </div>
        </div>
      </section>

      {/* لمن */}
      <section id="who" className="scroll-mt-16 border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-2">
          <div>
            <div className="eyebrow">{t("لمن", "Who it is for")}</div>
            <h2 className="hl mt-2 text-[26px] font-bold">{t("للمنشآت التي تستعد للاعتماد أو لتجديده", "For facilities preparing for accreditation or its renewal")}</h2>
            <div className="mt-8 divide-y divide-line border-y border-line">
              <div className="py-5">
                <h3 className="text-[16px] font-bold">{t("مراكز الأسنان", "Dental centers")}</h3>
                <p className="mt-1 text-[14px] leading-7 text-muted">{t("وفق المعايير الوطنية لمراكز الأسنان.", "Against the national standards for dental centers.")}</p>
              </div>
              <div className="py-5">
                <h3 className="text-[16px] font-bold">{t("المجمعات الطبية", "Medical complexes")}</h3>
                <p className="mt-1 text-[14px] leading-7 text-muted">{t("مجمعات الأسنان والجلدية والتجميل، وفق معايير المراكز والمجمعات الطبية الخارجية.", "Dental, dermatology and aesthetics complexes, against the standards for ambulatory care centers.")}</p>
              </div>
            </div>
          </div>
          <div>
            <div className="eyebrow">{t("لماذا حلول الأسنان", "Why Dental Solutions")}</div>
            <div className="mt-6 space-y-7">
              {WHY.map((w) => (
                <div key={w.en[0]} className="flex gap-4">
                  <span className="mt-2 h-2 w-2 shrink-0 bg-accent" />
                  <div>
                    <h3 className="text-[16px] font-bold">{w[lang][0]}</h3>
                    <p className="mt-1 text-[14px] leading-7 text-muted">{w[lang][1]}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* توضيح: الاستقلال عن جهة الاعتماد */}
      <section id="disclaimer" className="scroll-mt-16 border-b border-line bg-paper">
        <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-6 px-5 py-16 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div>
            <div className="eyebrow">{t("توضيح", "Disclaimer")}</div>
            <h2 className="hl mt-2 text-[24px] font-bold">{t("جهة استشارية مستقلة", "An independent consulting firm")}</h2>
          </div>
          <div className="divide-y divide-line border-y border-line text-[14.5px] leading-8">
            <p className="py-4">{t("يتمتع فريق حلول الأسنان بخبرة عملية في مجال اعتماد المنشآت الصحية، ويقدّم خدماته بصفته جهة استشارية.",
              "The Dental Solutions team has practical experience in healthcare accreditation and offers its services as a consulting firm.")}</p>
            <p className="py-4">{t("حلول الأسنان لا تتبع المركز السعودي لاعتماد المنشآت الصحية (سباهي) ولا تمثّله.",
              "Dental Solutions is not affiliated with the Saudi Central Board for Accreditation of Healthcare Institutions (CBAHI) and does not represent it.")}</p>
            <p className="py-4">{t("قرار الاعتماد يصدر عن المركز وحده، وما تعرضه المنصة من نسب ونتائج تقديرٌ لجاهزية المنشأة وليس قرار اعتماد.",
              "The accreditation decision is made by CBAHI alone. The scores and results shown on this platform are an estimate of a facility's readiness, not an accreditation decision.")}</p>
          </div>
        </div>
      </section>

      {/* التواصل */}
      <section id="request" className="scroll-mt-16 bg-brand-900 text-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div>
            <div className="mb-5 h-px w-14 bg-accent-300" />
            <h2 className="hl text-[28px] font-bold">{t("لنبدأ معاً", "Let us get started")}</h2>
            <p className="mt-3 max-w-md text-[15px] leading-8 text-white/70">
              {t("اطلبوا زيارة تقييم لمنشأتكم، أو عرضاً للوصول إلى الاعتماد، أو أرسلوا استفساركم، وسنتواصل معكم على الرقم المسجَّل.",
                "Request an assessment visit, a quote for the path to accreditation, or ask us anything. We will get back to you on your number.")}
            </p>
            {WHATSAPP && (
              <a href={waLink(t("السلام عليكم، أرغب في الاستفسار عن تهيئة منشأتي للاعتماد", "Hello, I would like to ask about preparing my facility for accreditation"))} target="_blank" rel="noopener noreferrer"
                className="mt-8 inline-flex items-center gap-3 border border-white/20 px-5 py-3 text-[14px] font-semibold hover:border-white/60">
                {t("واتساب", "WhatsApp")} <span className="code text-accent-300">{WHATSAPP}</span>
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
          <span>{t("حلول الأسنان للاستشارات وتطوير الأعمال", "Dental Solutions for Consulting and Business Development")}</span>
          <span>{t("جهة استشارية مستقلة، غير تابعة للمركز السعودي لاعتماد المنشآت الصحية.", "An independent consulting firm, not affiliated with the Saudi Central Board for Accreditation of Healthcare Institutions.")}</span>
        </div>
      </footer>
    </div>
  );
}
